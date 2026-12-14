/**
 * Merkle tree hashing, inclusion proofs and consistency proofs as specified in
 * RFC 6962 §2.1 and RFC 9162 §2.1 (Certificate Transparency).
 *   leaf hash = SHA-256(0x00 || leaf)
 *   node hash = SHA-256(0x01 || left || right)
 */
import { concatBytes, equalBytes, sha256 } from './bytes';

export type Hash = Uint8Array;

export const EMPTY_ROOT: Hash = sha256(new Uint8Array(0));

export function leafHash(data: Uint8Array): Hash {
  return sha256(concatBytes(new Uint8Array([0]), data));
}

export function nodeHash(left: Hash, right: Hash): Hash {
  return sha256(concatBytes(new Uint8Array([1]), left, right));
}

/** Largest power of two strictly smaller than n (n >= 2). */
function splitPoint(n: number): number {
  let k = 1;
  while (k * 2 < n) k *= 2;
  return k;
}

/** Merkle Tree Hash over leaves[lo, hi). Memoised per call site via cache. */
export class Tree {
  private cache = new Map<string, Hash>();
  readonly leaves: Hash[];
  constructor(leaves: Hash[]) {
    this.leaves = leaves;
  }

  get size(): number {
    return this.leaves.length;
  }

  mth(lo = 0, hi = this.leaves.length): Hash {
    const n = hi - lo;
    if (n === 0) return EMPTY_ROOT;
    if (n === 1) return this.leaves[lo];
    const key = `${lo}:${hi}`;
    const hit = this.cache.get(key);
    if (hit) return hit;
    const k = splitPoint(n);
    const h = nodeHash(this.mth(lo, lo + k), this.mth(lo + k, hi));
    this.cache.set(key, h);
    return h;
  }

  /** RFC 6962 PATH(m, D[n]) for tree of size n (prefix of leaves). */
  inclusionProof(m: number, n = this.leaves.length): Hash[] {
    if (m < 0 || m >= n || n > this.leaves.length) throw new Error('index out of range');
    const path = (m: number, lo: number, hi: number): Hash[] => {
      const len = hi - lo;
      if (len <= 1) return [];
      const k = splitPoint(len);
      if (m < k) return [...path(m, lo, lo + k), this.mth(lo + k, hi)];
      return [...path(m - k, lo + k, hi), this.mth(lo, lo + k)];
    };
    return path(m, 0, n);
  }

  /** RFC 6962 PROOF(m, D[n]): consistency between sizes m and n. */
  consistencyProof(m: number, n = this.leaves.length): Hash[] {
    if (m < 0 || m > n || n > this.leaves.length) throw new Error('size out of range');
    if (m === 0 || m === n) return [];
    const sub = (m: number, lo: number, hi: number, b: boolean): Hash[] => {
      const len = hi - lo;
      if (m === len) return b ? [] : [this.mth(lo, hi)];
      const k = splitPoint(len);
      if (m <= k) return [...sub(m, lo, lo + k, b), this.mth(lo + k, hi)];
      return [...sub(m - k, lo + k, hi, false), this.mth(lo, lo + k)];
    };
    return sub(m, 0, n, true);
  }
}

/** RFC 9162 §2.1.3.2 — verify an inclusion proof. */
export function verifyInclusion(
  leaf: Hash,
  index: number,
  treeSize: number,
  proof: Hash[],
  root: Hash,
): boolean {
  if (index < 0 || index >= treeSize) return false;
  let fn = index;
  let sn = treeSize - 1;
  let r = leaf;
  for (const p of proof) {
    if (sn === 0) return false;
    if (fn % 2 === 1 || fn === sn) {
      r = nodeHash(p, r);
      if (fn % 2 === 0) {
        while (!(fn % 2 === 1 || fn === 0)) {
          fn = Math.floor(fn / 2);
          sn = Math.floor(sn / 2);
        }
      }
    } else {
      r = nodeHash(r, p);
    }
    fn = Math.floor(fn / 2);
    sn = Math.floor(sn / 2);
  }
  return sn === 0 && equalBytes(r, root);
}

/** RFC 9162 §2.1.4.2 — verify a consistency proof between two tree heads. */
export function verifyConsistency(
  first: number,
  second: number,
  firstRoot: Hash,
  secondRoot: Hash,
  proof: Hash[],
): boolean {
  if (first > second) return false;
  if (first === second) return proof.length === 0 && equalBytes(firstRoot, secondRoot);
  if (first === 0) return proof.length === 0; // empty tree is consistent with anything
  const isPow2 = (first & (first - 1)) === 0;
  const path = isPow2 ? [firstRoot, ...proof] : [...proof];
  if (path.length === 0) return false;
  let fn = first - 1;
  let sn = second - 1;
  while (fn % 2 === 1) {
    fn = Math.floor(fn / 2);
    sn = Math.floor(sn / 2);
  }
  let fr = path[0];
  let sr = path[0];
  for (const c of path.slice(1)) {
    if (sn === 0) return false;
    if (fn % 2 === 1 || fn === sn) {
      fr = nodeHash(c, fr);
      sr = nodeHash(c, sr);
      if (fn % 2 === 0) {
        while (!(fn % 2 === 1 || fn === 0)) {
          fn = Math.floor(fn / 2);
          sn = Math.floor(sn / 2);
        }
      }
    } else {
      sr = nodeHash(sr, c);
    }
    fn = Math.floor(fn / 2);
    sn = Math.floor(sn / 2);
  }
  return sn === 0 && equalBytes(fr, firstRoot) && equalBytes(sr, secondRoot);
}
