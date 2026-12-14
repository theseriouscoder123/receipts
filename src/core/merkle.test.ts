import { describe, expect, it } from 'vitest';
import { utf8ToBytes } from './bytes';
import { Tree, leafHash, verifyConsistency, verifyInclusion } from './merkle';

const leaves = (n: number) => Array.from({ length: n }, (_, i) => leafHash(utf8ToBytes(`leaf-${i}`)));

describe('RFC 6962 / 9162 Merkle proofs', () => {
  it('inclusion proofs verify for every index of trees up to 40 leaves', () => {
    for (let n = 1; n <= 40; n++) {
      const t = new Tree(leaves(n));
      const root = t.mth();
      for (let m = 0; m < n; m++) {
        const p = t.inclusionProof(m);
        expect(verifyInclusion(t.leaves[m], m, n, p, root)).toBe(true);
        // wrong leaf, wrong index, tampered proof must fail
        expect(verifyInclusion(leafHash(utf8ToBytes('x')), m, n, p, root)).toBe(false);
        if (n > 1) expect(verifyInclusion(t.leaves[m], (m + 1) % n, n, p, root)).toBe(false);
        if (p.length) {
          const bad = p.map((h) => h.slice());
          bad[0][0] ^= 1;
          expect(verifyInclusion(t.leaves[m], m, n, bad, root)).toBe(false);
        }
      }
    }
  });

  it('consistency proofs verify for all 0 < m <= n <= 40, and fail on a fork', () => {
    const all = leaves(40);
    const full = new Tree(all);
    for (let n = 1; n <= 40; n++) {
      for (let m = 1; m <= n; m++) {
        const p = full.consistencyProof(m, n);
        expect(verifyConsistency(m, n, full.mth(0, m), full.mth(0, n), p)).toBe(true);
      }
    }
    // fork: rewrite leaf 3, old checkpoint at size 8 must not be consistent with new tree at 12
    const forked = all.slice(0, 12);
    forked[3] = leafHash(utf8ToBytes('rewritten'));
    const ft = new Tree(forked);
    const p = ft.consistencyProof(8, 12);
    expect(verifyConsistency(8, 12, full.mth(0, 8), ft.mth(0, 12), p)).toBe(false);
  });

  it('matches the RFC 6962 reference root for the empty tree', () => {
    // SHA-256 of the empty string
    const hex = Array.from(new Tree([]).mth(), (b) => b.toString(16).padStart(2, '0')).join('');
    expect(hex).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  });
});
