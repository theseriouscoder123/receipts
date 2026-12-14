import { describe, expect, it } from 'vitest';
import { correctRecord, revokeRecord, seededState, latestCheckpoint } from './ledger';
import { decodeReceipt, encodeReceipt, liveStatus, makeReceipt, verifyOffline } from './receipt';
import { runMonitor } from './monitor';
import { runAttack, type AttackId } from './tamper';

describe('ledger, receipts and monitor', () => {
  it('a fresh seeded log is clean and every receipt verifies offline', () => {
    const s = seededState();
    expect(runMonitor(s)).toEqual([]);
    for (const r of s.db) {
      const rc = decodeReceipt(encodeReceipt(makeReceipt(s, r)));
      const v = verifyOffline(rc);
      expect(v.ok, JSON.stringify(v.checks)).toBe(true);
      expect(latestCheckpoint(s).cosigs.length).toBe(2);
    }
  });

  it('receipts stay under a single-QR budget', () => {
    const s = seededState();
    const len = encodeReceipt(makeReceipt(s, s.db[0])).length;
    expect(len).toBeLessThan(2000);
  });

  it('an edited receipt fails offline verification', () => {
    const s = seededState();
    const rc = makeReceipt(s, s.db[0]);
    rc.rec.fields = { ...rc.rec.fields, area: '5.00 ha' };
    const v = verifyOffline(rc);
    expect(v.ok).toBe(false);
    expect(v.checks.find((c) => c.id === 'commit')?.ok).toBe(false);
  });

  it('corrections and revocations are linked entries, and old receipts learn their live status', () => {
    const s = seededState();
    const original = s.db[0];
    const oldReceipt = makeReceipt(s, original);
    correctRecord(s, original.rid, { ...original.fields, area: '0.85 ha' });
    expect(liveStatus(s, oldReceipt)).toMatchObject({ kind: 'superseded', byVer: 2 });
    revokeRecord(s, original.rid);
    expect(liveStatus(s, oldReceipt)).toMatchObject({ kind: 'revoked' });
    expect(verifyOffline(oldReceipt).ok).toBe(true); // still a valid receipt *as of its checkpoint*
    expect(runMonitor(s)).toEqual([]);
  });

  const expectations: Record<AttackId, string> = {
    edit: 'edited',
    delete: 'deleted',
    backdate: 'backdated',
    rewrite: 'history-rewritten',
    split: 'split-view',
    rogue: 'rogue-key',
  };
  for (const [attack, kind] of Object.entries(expectations)) {
    it(`monitor catches attack: ${attack}`, () => {
      const s = seededState();
      runAttack(s, attack as AttackId);
      const kinds = runMonitor(s).map((f) => f.kind);
      expect(kinds).toContain(kind);
    });
  }

  it('witnesses refuse to co-sign a forked checkpoint', () => {
    const s = seededState();
    runAttack(s, 'split');
    expect(s.equivocations.length).toBeGreaterThan(0);
    expect(Object.values(s.witnesses).every((w) => w.refused.length > 0)).toBe(true);
  });

  it('a receipt signed with a rogue key fails offline', () => {
    const s = seededState();
    const { rid } = runAttack(s, 'rogue');
    const rec = s.db.find((r) => r.rid === rid)!;
    const v = verifyOffline(makeReceipt(s, rec));
    expect(v.ok).toBe(false);
    expect(v.checks.find((c) => c.id === 'issuerKey')?.ok).toBe(false);
  });
});
