/**
 * Insider attacks for the Tamper Lab. Each one mutates state the way a dishonest
 * clerk or a compromised server could. The monitor and witnesses must catch them.
 */
import { b64u } from './bytes';
import { LOG_KEY, LOG_ORIGIN, ROGUE_KEY, sign } from './keys';
import {
  DAY,
  checkpointBody,
  entryLeafHash,
  issueRecord,
  latestCheckpoint,
  requestCosignatures,
  type Checkpoint,
  type State,
} from './ledger';
import { Tree } from './merkle';

export type AttackId = 'edit' | 'delete' | 'backdate' | 'rewrite' | 'split' | 'rogue';
export const ATTACKS: AttackId[] = ['edit', 'delete', 'backdate', 'rewrite', 'split', 'rogue'];

function pickActive(s: State, dept?: string) {
  return s.db.find((r) => r.status === 'active' && r.leaf !== null && (!dept || r.dept === dept));
}

export function runAttack(s: State, id: AttackId, now = Date.now()): { rid?: string } {
  switch (id) {
    case 'edit': {
      const r = pickActive(s, 'revenue') ?? pickActive(s);
      if (!r) throw new Error('No record to edit');
      const k = Object.keys(r.fields)[Object.keys(r.fields).length - 1];
      r.fields = { ...r.fields, [k]: r.fields[k].startsWith('9') ? '1.00 ha' : '9.99 ha' };
      if (r.dept !== 'revenue') r.fields = { ...r.fields, [k]: `${r.fields[k]} (edited)` };
      return { rid: r.rid };
    }
    case 'delete': {
      const r = pickActive(s, 'rti') ?? pickActive(s);
      if (!r) throw new Error('No record to delete');
      s.db = s.db.filter((x) => x !== r);
      return { rid: r.rid };
    }
    case 'backdate': {
      const r = issueRecord(
        s,
        { dept: 'cert', fields: { holder: 'Backdated Applicant', district: 'Pune', type: 'Domicile' }, issuedAt: now - 365 * DAY },
        now,
      );
      return { rid: r.rid };
    }
    case 'rewrite': {
      // Insider edits an OLD entry directly in the log storage. No new checkpoint.
      const i = Math.min(1, s.log.length - 1);
      if (i < 0) throw new Error('Log is empty');
      const e = s.log[i];
      s.log[i] = { ...e, commit: b64u(new Uint8Array(32).fill(7)) };
      return { rid: e.rid };
    }
    case 'split': {
      // Log operator shows a different history to one party: same size, different last entry.
      const latest = latestCheckpoint(s);
      if (!latest || latest.cp.size === 0) throw new Error('Nothing to fork');
      const forkLog = s.log.slice(0, latest.cp.size).map((e) => ({ ...e }));
      forkLog[forkLog.length - 1] = { ...forkLog[forkLog.length - 1], commit: b64u(new Uint8Array(32).fill(9)) };
      const tree = new Tree(forkLog.map(entryLeafHash));
      const body = { origin: LOG_ORIGIN, size: tree.size, root: b64u(tree.mth()), ts: now };
      const forked: Checkpoint = { ...body, sig: sign(checkpointBody(body), LOG_KEY) };
      requestCosignatures(s, forked, tree, now);
      return { rid: forkLog[forkLog.length - 1].rid };
    }
    case 'rogue': {
      const r = issueRecord(
        s,
        { dept: 'revenue', fields: { owner: 'Forged Owner', village: 'Wagholi', survey: '214/2B', area: '0.81 ha' }, key: ROGUE_KEY },
        now,
      );
      return { rid: r.rid };
    }
  }
}
