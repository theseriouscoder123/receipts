/**
 * Receipts ledger: department databases (private, mutable), the public
 * append-only log, signed checkpoints and witness co-signatures.
 * Everything lives in one serialisable state object (persisted to localStorage).
 */
import { b64u, canonical, concatBytes, fromB64u, sha256, utf8ToBytes } from './bytes';
import {
  DEPTS,
  ISSUER_KEYS,
  LOG_KEY,
  LOG_ORIGIN,
  WITNESSES,
  sign,
  verifySig,
  type Dept,
  type KeyPair,
  type WitnessId,
} from './keys';
import { Tree, leafHash, verifyConsistency, type Hash } from './merkle';

export const DAY = 24 * 60 * 60 * 1000;

export type RecordStatus = 'active' | 'superseded' | 'revoked';

/** A row in a department's own database. Contains personal data. Never published. */
export interface DbRecord {
  rid: string; // public reference number, e.g. RTI/2027/000012
  dept: Dept;
  ver: number;
  fields: Record<string, string>;
  salt: string; // b64u, 32 bytes
  issuedAt: number; // date the department claims it issued the record
  leaf: number | null; // index of its log entry
  status: RecordStatus;
}

/** Public log entry. Hashes and metadata only, no personal data. */
export interface LogEntry {
  t: 'record' | 'revocation';
  rid: string;
  dept: Dept;
  ver: number;
  commit?: string; // b64u SHA-256(canonical(fields) || salt) — record entries only
  prev?: number; // leaf index of the version this entry supersedes / revokes
  issuedAt: number;
  loggedAt: number;
  kid: string;
  sig: string; // issuer signature over issuerMessage(entry)
}

export interface Checkpoint {
  origin: string;
  size: number;
  root: string; // b64u
  ts: number;
  sig: string; // log signature over checkpointBody()
}

export interface Cosig {
  w: WitnessId;
  sig: string;
}

export interface WitnessState {
  size: number;
  root: string;
  ts: number;
  refused: { reason: string; at: number; offered: Checkpoint; held: { size: number; root: string } }[];
}

export interface Equivocation {
  a: Checkpoint;
  b: Checkpoint;
  detectedBy: WitnessId;
  at: number;
}

export interface State {
  db: DbRecord[];
  log: LogEntry[];
  checkpoints: { cp: Checkpoint; cosigs: Cosig[] }[];
  witnesses: Record<WitnessId, WitnessState>;
  equivocations: Equivocation[];
  counters: Record<Dept, number>;
}

/* ------------------------------------------------------------------ hashing */

export function commitFor(fields: Record<string, string>, salt: string): string {
  return b64u(sha256(concatBytes(utf8ToBytes(canonical(fields)), fromB64u(salt))));
}

export function issuerMessage(e: Omit<LogEntry, 'sig' | 'loggedAt'>): string {
  return ['receipts/v1/issue', e.t, e.rid, e.dept, e.ver, e.commit ?? '-', e.prev ?? '-', e.issuedAt, e.kid].join('\n');
}

export function entryLeafHash(e: LogEntry): Hash {
  return leafHash(utf8ToBytes(canonical(e)));
}

export function checkpointBody(cp: Omit<Checkpoint, 'sig'>): string {
  return `${cp.origin}\n${cp.size}\n${cp.root}\n${cp.ts}\n`;
}

export function witnessMessage(w: WitnessId, cp: Omit<Checkpoint, 'sig'>): string {
  return `cosignature/v1\n${w}\n${checkpointBody(cp)}`;
}

export function verifyCheckpointSig(cp: Checkpoint): boolean {
  return cp.origin === LOG_ORIGIN && verifySig(checkpointBody(cp), fromB64u(cp.sig), LOG_KEY.pub);
}

export function verifyCosig(cp: Checkpoint, c: Cosig): boolean {
  const w = WITNESSES.find((x) => x.id === c.w);
  return !!w && verifySig(witnessMessage(c.w, cp), fromB64u(c.sig), w.key.pub);
}

export function treeOf(log: LogEntry[]): Tree {
  return new Tree(log.map(entryLeafHash));
}

/* -------------------------------------------------------------------- state */

export function emptyState(): State {
  return {
    db: [],
    log: [],
    checkpoints: [],
    witnesses: Object.fromEntries(
      WITNESSES.map((w) => [w.id, { size: 0, root: b64u(new Tree([]).mth()), ts: 0, refused: [] }]),
    ) as unknown as Record<WitnessId, WitnessState>,
    equivocations: [],
    counters: { revenue: 0, rti: 0, cert: 0 },
  };
}

const PREFIX: Record<Dept, string> = { revenue: 'LR', rti: 'RTI', cert: 'DOM' };

function nextRid(s: State, dept: Dept): string {
  s.counters[dept] += 1;
  return `${PREFIX[dept]}/2027/${String(s.counters[dept]).padStart(6, '0')}`;
}

function randomSalt(): string {
  const b = new Uint8Array(32);
  crypto.getRandomValues(b);
  return b64u(b);
}

function makeEntry(
  partial: Omit<LogEntry, 'sig' | 'loggedAt' | 'kid'>,
  key: KeyPair,
  now: number,
): LogEntry {
  const unsigned = { ...partial, kid: key.kid };
  return { ...unsigned, loggedAt: now, sig: sign(issuerMessage(unsigned), key) };
}

/** Log operator signs a new checkpoint, then asks every witness to co-sign it. */
export function publishCheckpoint(s: State, now = Date.now()): { cp: Checkpoint; cosigs: Cosig[] } {
  const tree = treeOf(s.log);
  const body = { origin: LOG_ORIGIN, size: tree.size, root: b64u(tree.mth()), ts: now };
  const cp: Checkpoint = { ...body, sig: sign(checkpointBody(body), LOG_KEY) };
  const cosigs = requestCosignatures(s, cp, tree, now);
  const item = { cp, cosigs };
  s.checkpoints.push(item);
  return item;
}

/**
 * Each witness co-signs only if the new checkpoint is signed by the log AND is
 * consistent with the last checkpoint that witness saw. Otherwise it refuses and,
 * for same-size forks, keeps both signed heads as proof of equivocation.
 */
export function requestCosignatures(s: State, cp: Checkpoint, tree: Tree | null, now: number): Cosig[] {
  const out: Cosig[] = [];
  for (const w of WITNESSES) {
    const held = s.witnesses[w.id];
    let ok = verifyCheckpointSig(cp);
    let reason = ok ? '' : 'bad-log-signature';
    if (ok) {
      if (cp.size < held.size) {
        ok = false;
        reason = 'rollback';
      } else if (cp.size === held.size) {
        ok = cp.root === held.root;
        reason = ok ? '' : 'same-size-different-root';
      } else if (held.size > 0) {
        const proof = tree && tree.size >= cp.size ? tree.consistencyProof(held.size, cp.size) : [];
        ok = verifyConsistency(held.size, cp.size, fromB64u(held.root), fromB64u(cp.root), proof);
        reason = ok ? '' : 'inconsistent-with-history';
      }
    }
    if (ok) {
      s.witnesses[w.id] = { ...held, size: cp.size, root: cp.root, ts: cp.ts };
      out.push({ w: w.id, sig: sign(witnessMessage(w.id, cp), w.key) });
    } else {
      held.refused.push({ reason, at: now, offered: cp, held: { size: held.size, root: held.root } });
      if (reason === 'same-size-different-root') {
        const original = [...s.checkpoints].reverse().find((c) => c.cp.size === cp.size && c.cp.root === held.root);
        if (original) s.equivocations.push({ a: original.cp, b: cp, detectedBy: w.id, at: now });
      }
    }
  }
  return out;
}

export interface IssueInput {
  dept: Dept;
  fields: Record<string, string>;
  issuedAt?: number;
  key?: KeyPair; // default: the department's registered key
  log?: boolean; // default true
}

export function issueRecord(s: State, input: IssueInput, now = Date.now()): DbRecord {
  const rid = nextRid(s, input.dept);
  const rec: DbRecord = {
    rid,
    dept: input.dept,
    ver: 1,
    fields: { ...input.fields },
    salt: randomSalt(),
    issuedAt: input.issuedAt ?? now,
    leaf: null,
    status: 'active',
  };
  if (input.log !== false) {
    const entry = makeEntry(
      { t: 'record', rid, dept: rec.dept, ver: 1, commit: commitFor(rec.fields, rec.salt), issuedAt: rec.issuedAt },
      input.key ?? ISSUER_KEYS[input.dept],
      now,
    );
    s.log.push(entry);
    rec.leaf = s.log.length - 1;
  }
  s.db.push(rec);
  if (input.log !== false) publishCheckpoint(s, now);
  return rec;
}

export function currentVersion(s: State, rid: string): DbRecord | undefined {
  return s.db.filter((r) => r.rid === rid).sort((a, b) => b.ver - a.ver)[0];
}

/** Corrections never overwrite: they append a new linked entry (v+1). */
export function correctRecord(s: State, rid: string, fields: Record<string, string>, now = Date.now()): DbRecord {
  const cur = currentVersion(s, rid);
  if (!cur || cur.status !== 'active' || cur.leaf === null) throw new Error('No active logged record to correct');
  const rec: DbRecord = { ...cur, ver: cur.ver + 1, fields: { ...fields }, salt: randomSalt(), issuedAt: now, leaf: null };
  const entry = makeEntry(
    { t: 'record', rid, dept: cur.dept, ver: rec.ver, commit: commitFor(rec.fields, rec.salt), prev: cur.leaf, issuedAt: now },
    ISSUER_KEYS[cur.dept],
    now,
  );
  s.log.push(entry);
  rec.leaf = s.log.length - 1;
  cur.status = 'superseded';
  s.db.push(rec);
  publishCheckpoint(s, now);
  return rec;
}

export function revokeRecord(s: State, rid: string, now = Date.now()): void {
  const cur = currentVersion(s, rid);
  if (!cur || cur.status !== 'active' || cur.leaf === null) throw new Error('No active logged record to revoke');
  const entry = makeEntry(
    { t: 'revocation', rid, dept: cur.dept, ver: cur.ver, prev: cur.leaf, issuedAt: now },
    ISSUER_KEYS[cur.dept],
    now,
  );
  s.log.push(entry);
  cur.status = 'revoked';
  publishCheckpoint(s, now);
}

export function latestCheckpoint(s: State) {
  return s.checkpoints[s.checkpoints.length - 1];
}

/** Life of a reference number in the public log: v1 → v2 → revoked. */
export function historyOf(s: State, rid: string): { index: number; entry: LogEntry }[] {
  return s.log.map((entry, index) => ({ index, entry })).filter((x) => x.entry.rid === rid);
}

/* -------------------------------------------------------------------- seed */

export const SEED: { dept: Dept; fields: Record<string, string>; daysAgo: number }[] = [
  { dept: 'revenue', fields: { owner: 'Asha Patil', village: 'Wagholi', survey: '214/2B', area: '0.81 ha' }, daysAgo: 9 },
  { dept: 'rti', fields: { applicant: 'Ravi Kulkarni', subject: 'Road repair budget, Ward 12', decision: 'Information provided' }, daysAgo: 8 },
  { dept: 'cert', fields: { holder: 'Meera Joshi', district: 'Pune', type: 'Domicile' }, daysAgo: 7 },
  { dept: 'revenue', fields: { owner: 'Sunil Gaikwad', village: 'Hinjawadi', survey: '88/1A', area: '1.20 ha' }, daysAgo: 5 },
  { dept: 'rti', fields: { applicant: 'Farah Shaikh', subject: 'School mid-day meal audit', decision: 'Partially provided' }, daysAgo: 3 },
  { dept: 'cert', fields: { holder: 'Kiran Deshmukh', district: 'Satara', type: 'Domicile' }, daysAgo: 1 },
];

export function seededState(now = Date.now()): State {
  const s = emptyState();
  for (const r of SEED) {
    const t = now - r.daysAgo * DAY;
    issueRecord(s, { dept: r.dept, fields: r.fields, issuedAt: t }, t);
  }
  return s;
}

export { DEPTS };
