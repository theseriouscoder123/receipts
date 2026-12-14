/**
 * Demo keys. These are derived from public seed strings ON PURPOSE so that a
 * receipt issued in one browser verifies offline in any other browser. A real
 * deployment keeps issuer and log private keys in an HSM.
 */
import { ed25519 } from '@noble/curves/ed25519.js';
import { b64u, sha256, utf8ToBytes } from './bytes';

export type Dept = 'revenue' | 'rti' | 'cert';
export const DEPTS: Dept[] = ['revenue', 'rti', 'cert'];

export interface KeyPair {
  kid: string;
  secret: Uint8Array;
  pub: Uint8Array;
}

function derive(seed: string, kid: string): KeyPair {
  const secret = sha256(utf8ToBytes(`receipts-demo/${seed}/v1`));
  return { kid, secret, pub: ed25519.getPublicKey(secret) };
}

export const LOG_ORIGIN = 'receipts.demo/log/v1';
export const LOG_KEY = derive('log', 'log-1');

export const WITNESSES = [
  { id: 'state-witness', key: derive('witness/state', 'w-state') },
  { id: 'civic-witness', key: derive('witness/civic', 'w-civic') },
] as const;
export type WitnessId = (typeof WITNESSES)[number]['id'];

export const ISSUER_KEYS: Record<Dept, KeyPair> = {
  revenue: derive('issuer/revenue', 'rev-2027-1'),
  rti: derive('issuer/rti', 'rti-2027-1'),
  cert: derive('issuer/cert', 'cert-2027-1'),
};

/** A key an insider generated on their own. It is NOT in the key registry. */
export const ROGUE_KEY = derive('rogue/insider', 'rev-2027-9');

/** Key registry that a verifier trusts offline (kid -> public key, dept). */
export const KEY_REGISTRY: Record<string, { dept: Dept; pub: string }> = Object.fromEntries(
  Object.entries(ISSUER_KEYS).map(([dept, k]) => [k.kid, { dept: dept as Dept, pub: b64u(k.pub) }]),
);

export function sign(msg: string, k: KeyPair): string {
  return b64u(ed25519.sign(utf8ToBytes(msg), k.secret));
}

export function verifySig(msg: string, sig: Uint8Array, pub: Uint8Array): boolean {
  try {
    return ed25519.verify(sig, utf8ToBytes(msg), pub);
  } catch {
    return false;
  }
}
