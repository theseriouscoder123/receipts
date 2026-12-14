/**
 * A receipt is everything a citizen needs to verify their record OFFLINE:
 * the record and its salt, the signed public log entry, an inclusion proof,
 * and a log checkpoint co-signed by independent witnesses.
 */
import { b64u, fromB64u } from './bytes';
import { KEY_REGISTRY, WITNESSES, verifySig } from './keys';
import {
  commitFor,
  entryLeafHash,
  historyOf,
  issuerMessage,
  latestCheckpoint,
  treeOf,
  verifyCheckpointSig,
  verifyCosig,
  type Checkpoint,
  type Cosig,
  type DbRecord,
  type LogEntry,
  type State,
} from './ledger';
import { verifyConsistency, verifyInclusion } from './merkle';

export interface Receipt {
  v: 1;
  rec: { rid: string; dept: DbRecord['dept']; ver: number; fields: Record<string, string>; salt: string };
  idx: number;
  entry: LogEntry;
  proof: string[];
  cp: Checkpoint;
  cos: Cosig[];
}

export function makeReceipt(s: State, rec: DbRecord): Receipt {
  if (rec.leaf === null) throw new Error('Record was never logged');
  const latest = latestCheckpoint(s);
  const tree = treeOf(s.log.slice(0, latest.cp.size));
  return {
    v: 1,
    rec: { rid: rec.rid, dept: rec.dept, ver: rec.ver, fields: rec.fields, salt: rec.salt },
    idx: rec.leaf,
    entry: s.log[rec.leaf],
    proof: tree.inclusionProof(rec.leaf, latest.cp.size).map(b64u),
    cp: latest.cp,
    cos: latest.cosigs,
  };
}

export function encodeReceipt(r: Receipt): string {
  return JSON.stringify(r);
}

export function decodeReceipt(text: string): Receipt {
  const r = JSON.parse(text.trim());
  if (!r || r.v !== 1 || !r.rec || !r.entry || !Array.isArray(r.proof) || !r.cp) throw new Error('Not a Receipts v1 receipt');
  return r as Receipt;
}

export type CheckId =
  | 'commit'
  | 'issuerKey'
  | 'issuerSig'
  | 'inclusion'
  | 'logSig'
  | 'witnesses'
  | 'backdate';

export interface Check {
  id: CheckId;
  ok: boolean;
  warn?: boolean; // advisory, not a hard failure
  detail?: Record<string, string | number>;
}

export const MIN_WITNESSES = 2;
const BACKDATE_TOLERANCE_MS = 24 * 60 * 60 * 1000;

/** Offline verification: uses only the receipt and keys built into the verifier. */
export function verifyOffline(r: Receipt): { ok: boolean; checks: Check[] } {
  const checks: Check[] = [];
  const e = r.entry;

  const commit = commitFor(r.rec.fields, r.rec.salt);
  checks.push({ id: 'commit', ok: e.t === 'record' && e.commit === commit && e.rid === r.rec.rid && e.ver === r.rec.ver });

  const reg = KEY_REGISTRY[e.kid];
  checks.push({ id: 'issuerKey', ok: !!reg && reg.dept === e.dept, detail: { kid: e.kid } });
  const { sig, loggedAt: _l, ...unsigned } = e;
  void _l;
  checks.push({ id: 'issuerSig', ok: !!reg && verifySig(issuerMessage(unsigned), fromB64u(sig), fromB64u(reg.pub)) });

  const inclusion = verifyInclusion(entryLeafHash(e), r.idx, r.cp.size, r.proof.map(fromB64u), fromB64u(r.cp.root));
  checks.push({ id: 'inclusion', ok: inclusion, detail: { index: r.idx, size: r.cp.size, hashes: r.proof.length } });

  checks.push({ id: 'logSig', ok: verifyCheckpointSig(r.cp) });

  const valid = new Set(r.cos.filter((c) => verifyCosig(r.cp, c)).map((c) => c.w));
  checks.push({ id: 'witnesses', ok: valid.size >= MIN_WITNESSES, detail: { valid: valid.size, of: WITNESSES.length } });

  const gap = e.loggedAt - e.issuedAt;
  checks.push({ id: 'backdate', ok: gap <= BACKDATE_TOLERANCE_MS, warn: true, detail: { days: Math.round(gap / 86400000) } });

  return { ok: checks.filter((c) => !c.warn).every((c) => c.ok) && checks.every((c) => c.ok || c.warn), checks };
}

export type LiveStatus =
  | { kind: 'unknown-log' }
  | { kind: 'fork' }
  | { kind: 'current'; latest: number }
  | { kind: 'superseded'; byVer: number; latest: number }
  | { kind: 'revoked'; latest: number };

/** Online check against this browser's copy of the public log. */
export function liveStatus(s: State, r: Receipt): LiveStatus {
  const latest = latestCheckpoint(s);
  if (!latest || latest.cp.size < r.cp.size) return { kind: 'unknown-log' };
  const tree = treeOf(s.log.slice(0, latest.cp.size));
  const consistent = verifyConsistency(
    r.cp.size,
    latest.cp.size,
    fromB64u(r.cp.root),
    fromB64u(latest.cp.root),
    tree.consistencyProof(r.cp.size, latest.cp.size),
  );
  if (!consistent) return { kind: 'fork' };
  const later = historyOf(s, r.rec.rid).filter((h) => h.index > r.idx && h.index < latest.cp.size);
  if (later.some((h) => h.entry.t === 'revocation')) return { kind: 'revoked', latest: latest.cp.size };
  const newer = later.filter((h) => h.entry.t === 'record').pop();
  if (newer) return { kind: 'superseded', byVer: newer.entry.ver, latest: latest.cp.size };
  return { kind: 'current', latest: latest.cp.size };
}
