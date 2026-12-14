# Receipts

**Govt records, but with receipts.** A Certificate-Transparency-style, append-only log for government records, built for **Incursion 2027 · Glass Wall · GW-4 (Bharat Trust Log)**.

Every certificate, land extract and RTI reply is committed to a public Merkle log as a salted hash. The citizen gets a signed **receipt** (a QR code) that proves, even offline, that the record was logged and has not been edited, deleted or backdated since.

> Prototype with synthetic data and public demo keys. Not an official government service.

## What's in the prototype

| Screen | What it shows |
|---|---|
| **Issuer portal** | A demo department issues a record, gets a receipt + QR. Corrections are logged as linked versions (v1 → v2), revocations as new entries, never overwrites. |
| **Citizen verifier** | Paste a receipt or scan its QR. Seven checks run in the browser with no network: commitment, registered issuer key, issuer signature, inclusion proof, log signature, witness co-signatures, backdating. Shows what a valid receipt does **not** prove. |
| **Public log explorer** | Signed checkpoint, witness status, every log entry (hashes and metadata only, no personal data), and a 1,00,000-record scale test. |
| **Tamper lab** | Six insider attacks (edit, delete, backdate, rewrite log history, split view, forged key) and an independent monitor that catches each with evidence. |

Everything runs in the browser. State is kept in `localStorage`; use **Tamper lab → Reset demo data** to start over.

## Cryptography

- Merkle tree hashing, inclusion proofs and consistency proofs exactly as RFC 6962 / RFC 9162 §2.1 (`src/core/merkle.ts`).
- `commit = SHA-256(canonical(record) ‖ 256-bit salt)`, `leaf = SHA-256(0x00 ‖ entry)`, `node = SHA-256(0x01 ‖ L ‖ R)`.
- Ed25519 signatures for issuers, the log operator and two witnesses (`@noble/curves`).
- Witnesses co-sign a checkpoint only if it is consistent with the last one they saw; a same-size fork produces a pair of signed checkpoints as proof of equivocation.
- Demo keys are derived from public seed strings **on purpose**, so a receipt issued on one device verifies on any other. A real deployment keeps keys in an HSM.

## UX4G compliance

The UI uses the official **UX4G Design System** npm package (`ux4g-web-components`, NeGD / MeitY), which UX4G recommends over the CDN for production.

`npm run check:ux4g` runs before every build and fails it if:

1. any `ux4g-*` class or `--ux4g-*` token is not in the installed UX4G stylesheet,
2. `app.css` hard-codes a colour or a px font size instead of a token,
3. a page has more or fewer than one `<h1>`,
4. a component uses an inline `style`,
5. any Hindi or Marathi string is missing.

Also followed: Noto Sans (bundled by UX4G), 1.8 line height for Devanagari, rem sizing with A- / A / A+ text controls, skip link and accessibility bar, light and dark themes, Material Icons Outlined at UX4G sizes, WCAG 2.1 AA focus and contrast tokens, English / हिन्दी / मराठी.

## Run locally

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # 15 tests: Merkle proofs, receipts, all six attacks
npm run build      # UX4G check + type check + production build in dist/
```

Requires Node 20 or newer.

## Deploy to Vercel via GitHub

1. Create an empty GitHub repository and push this folder:
   ```bash
   git init && git add . && git commit -m "Receipts prototype"
   git branch -M main
   git remote add origin https://github.com/<you>/receipts.git
   git push -u origin main
   ```
2. In Vercel, choose **Add New → Project**, import the repository and keep the detected settings (Framework: **Vite**, Build command: `npm run build`, Output directory: `dist`). Click **Deploy**.

No environment variables or database are needed. The app uses hash routes (`#/verify`), so no rewrite rules are required.

## Project layout

```
src/core/      merkle.ts, ledger.ts, receipt.ts, monitor.ts, tamper.ts, keys.ts (+ tests)
src/views/     Home, Issue, Verify, LogView, Lab
src/i18n.ts    English, Hindi, Marathi
src/app.css    layout only, UX4G tokens only
scripts/       check-ux4g.mjs, material-icons-outlined.json
```

Team TBD · Vishwakarma Institute of Technology, Pune
