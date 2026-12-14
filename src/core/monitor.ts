/**
 * Independent monitor: replays the public log against the department databases
 * and against every checkpoint the witnesses co-signed. Each finding carries the
 * evidence a reviewer needs; findings are leads for human review, not verdicts.
 */
import { fromB64u } from './bytes';
import { KEY_REGISTRY, verifySig } from './keys';
import {
  DAY,
  commitFor,
  issuerMessage,
  treeOf,
  verifyCheckpointSig,
  type State,
} from './ledger';
import { equalBytes } from './bytes';

export type FindingKind =
  | 'edited'
  | 'deleted'
  | 'backdated'
  | 'unlogged'
  | 'history-rewritten'
  | 'split-view'
  | 'rogue-key';

export interface Finding {
  kind: FindingKind;
  rid?: string;
  index?: number;
  evidence: Record<string, string | number>;
}

export function runMonitor(s: State): Finding[] {
  const out: Finding[] = [];

  // 1. Log history must match every checkpoint that was signed and co-signed.
  const tree = treeOf(s.log);
  for (const { cp, cosigs } of s.checkpoints) {
    if (!cosigs.length || !verifyCheckpointSig(cp)) continue;
    if (cp.size > tree.size) {
      out.push({ kind: 'history-rewritten', evidence: { checkpointSize: cp.size, logSize: tree.size, reason: 'entries removed' } });
      break;
    }
    const recomputed = tree.mth(0, cp.size);
    if (!equalBytes(recomputed, fromB64u(cp.root))) {
      // locate first differing entry by comparing per-leaf against earlier consistent checkpoint is costly; report root mismatch
      out.push({
        kind: 'history-rewritten',
        evidence: { checkpointSize: cp.size, signedRoot: cp.root, recomputedRoot: btoaUrl(recomputed), witnesses: cosigs.length },
      });
      break;
    }
  }

  // 2. Equivocation: two log-signed checkpoints, same size, different roots.
  const forks = new Map<string, { size: number; rootA: string; rootB: string; by: string[] }>();
  for (const eq of s.equivocations) {
    const key = `${eq.a.size}:${eq.a.root}:${eq.b.root}`;
    const f = forks.get(key) ?? { size: eq.a.size, rootA: eq.a.root, rootB: eq.b.root, by: [] };
    if (!f.by.includes(eq.detectedBy)) f.by.push(eq.detectedBy);
    forks.set(key, f);
  }
  for (const f of forks.values()) {
    out.push({ kind: 'split-view', evidence: { size: f.size, rootA: f.rootA, rootB: f.rootB, detectedBy: f.by.join(', ') } });
  }

  // 3. Every logged entry must be signed by a registered issuer key.
  s.log.forEach((e, index) => {
    const reg = KEY_REGISTRY[e.kid];
    const { sig, loggedAt: _l, ...unsigned } = e;
    void _l;
    if (!reg || reg.dept !== e.dept || !verifySig(issuerMessage(unsigned), fromB64u(sig), fromB64u(reg.pub))) {
      out.push({ kind: 'rogue-key', rid: e.rid, index, evidence: { kid: e.kid, registered: reg ? 'yes' : 'no' } });
    }
  });

  // 4. Department DB vs log.
  const latestRecordLeaf = new Map<string, number>();
  s.log.forEach((e, i) => {
    if (e.t === 'record') latestRecordLeaf.set(`${e.rid}#${e.ver}`, i);
  });
  for (const r of s.db) {
    if (r.leaf === null) {
      out.push({ kind: 'unlogged', rid: r.rid, evidence: { claimedIssue: r.issuedAt } });
      continue;
    }
    const e = s.log[r.leaf];
    if (!e) continue;
    const now = commitFor(r.fields, r.salt);
    if (e.commit !== now) {
      out.push({ kind: 'edited', rid: r.rid, index: r.leaf, evidence: { loggedCommit: e.commit ?? '-', currentCommit: now } });
    }
    if (e.loggedAt - e.issuedAt > DAY) {
      out.push({
        kind: 'backdated',
        rid: r.rid,
        index: r.leaf,
        evidence: { claimedIssue: e.issuedAt, firstLogged: e.loggedAt, days: Math.round((e.loggedAt - e.issuedAt) / DAY) },
      });
    }
  }
  const inDb = new Set(s.db.map((r) => `${r.rid}#${r.ver}`));
  for (const [key, index] of latestRecordLeaf) {
    if (!inDb.has(key)) {
      const [rid] = key.split('#');
      out.push({ kind: 'deleted', rid, index, evidence: { loggedCommit: s.log[index].commit ?? '-' } });
    }
  }
  return out;
}

function btoaUrl(b: Uint8Array): string {
  let s = '';
  b.forEach((x) => (s += String.fromCharCode(x)));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
