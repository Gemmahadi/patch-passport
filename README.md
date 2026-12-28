# Patch Passport
**Same name. Different patch.** A Stellar Testnet release-integrity demo for indie studios.

A studio and a tester can attest to the same exact release bytes. In this demo, a fictional game patch is copied and re-exported under the same name after one byte changes. The public evidence remains the same; only one file matches it.

## Run
Node.js 22+ is needed for the included local server and tests. No account, wallet, API key or dependency installation is needed to view:
```sh
npm start
# Open http://127.0.0.1:4173
```
Open the verifier over HTTPS or localhost so browser Web Crypto is available. You can also serve the `site/` folder with `python3 -m http.server 4173 --bind 127.0.0.1 --directory site`.

## 45-second judge walkthrough
1. Wait for **2 of 2 stamps verified**. Click **Open transaction** on each role card; Stellar Testnet Horizon returns the real ledger record. Its **operations** link opens the `manage_data` record.
2. Choose **Studio copy**. The local digest is identical to the two historical stamps.
3. Choose **Re-exported copy**. Filename and size are the same, but one byte changed. Both ledger proofs remain valid; the local file does not match.
4. Download either sample and choose it from disk for the same result. Verification makes no upload. **Recheck Testnet** refreshes the historical proof if Horizon was unavailable.

## Public proof
Demo case: `night-market-042`, plain-text synthetic patch, two **161-byte** files. The one-byte change is refund retry count `2` → `9`; this intentionally does not model a real player, studio release, or test outcome.

| Role | Testnet transaction | Ledger |
|---|---|---:|
| Studio | [badcc10a…d61689f](https://horizon-testnet.stellar.org/transactions/badcc10a31c8dbd4724df50ec000665abdab961807035fc20686c2a29d61689f) | 6248132 |
| Tester | [2f161fdc…695d7d](https://horizon-testnet.stellar.org/transactions/2f161fdc9b5444993609b3e008856deb4356a88ae705583346e49dccee695d7d) | 6248143 |

Pinned SHA-256: `0d88d2aa5712d24e20e1a3a11dd84f401864566bfbe1ed61eedb5cbaaaa21fac`.

## Architecture / trust
- `site/passport.json` pins the release, digest, two distinct account addresses and transaction hashes. The demo has one pinned manifest. For a real workflow, distribute a manifest over a trusted channel and exchange role addresses independently; allowing an arbitrary manifest is not a trust decision.
- Stellar classic `manage_data`; one operation per transaction from the expected source. Name: `passport:<release>:<role>:v1`. Value: raw 32-byte hash (displayed as Base64 by Horizon). The full transaction and its operations must be successful and agree with the pinned address, key, value and hash. No Soroban contract is used or claimed. Testnet reset/history removal can make otherwise correct proof unavailable.
- Web Crypto hashes the file locally (max 64 MiB). The verifier sends four GETs to a fixed Horizon Testnet host, by public transaction ID, independent of the file. No upload, analytics, wallet pop-up or identity collection. HTTP requests still expose ordinary connection metadata to Horizon. Do not attest low-entropy secrets: anyone who guesses the bytes can compare the public hash.
- A byte match is not a malware scan, name validation, beneficial-owner identity proof or a claim that QA actually ran. The demo addresses are separate keys, not separate human reviewers; the test funds have no monetary value. This application trusts Horizon's read API, not a browser light client.
- A mismatched local file, a disqualified role proof, and unavailable proof are separate states. The browser never shows a match without both live valid proofs.

## Reproduce
```sh
npm test                   # no install needed; uses Node's built-in test runner
npm run verify:live        # queries the pinned proof, changes nothing
# Optional only if Testnet resets or you need new demo proof:
npm ci
npm run seed:testnet -- --publish-fictional-digest
npm run verify:live
```
The optional seeder creates and funds fresh disposable Testnet-only accounts with the public Friendbot, writes two `manage_data` records, validates them by reading Horizon, and atomically replaces `site/passport.json` on success. It only reads the two checked-in synthetic fixtures and supplies no user keys or real assets. If a partial write occurs, do not assume it was reverted: Testnet history remains public. An already successful Studio transaction for this same demo can be reused with `--reuse-studio TX_HASH`. Never enter your wallet seed. For a future real issuer, the two roles should control keys separately and use a separate operator workflow.

QA details and browser captures are under `docs/`. Optional UI regression: run the server, install Python Playwright and Chromium in a test environment, set `CHROMIUM_BIN` to that executable, and run `python3 scripts/browser-smoke.py`. It includes live proofs and two explicitly simulated failure cases; it does not deploy or submit.

## Robo handoff
Keep both the public source repo and the deployed site. Unzip, place the contents of `patch-passport/` in the repo root, and keep the committed `site/passport.json`. Deploy **only `site/`** on an HTTPS static host (no build; Netlify publish directory `site`, no DB, env vars or Functions). Then open the actual live HTTPS origin in a fresh browser, repeat steps 1–4, and record the live URL plus both Testnet transactions. Do not submit the localhost or preview URL as a public demo. The [organizer brief](https://www.risein.com/programs/stellar-hacks-full-orbit) and [DoraHacks rules](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/rules) govern final entry; verify the submission form, eligibility and human verification separately. No public repo, web deploy or contest submission was made by this build.

References: [Stellar Manage Data operation](https://developers.stellar.org/docs/data/apis/horizon/api-reference/resources/operations/object/manage-data), [Horizon transactions](https://developers.stellar.org/docs/data/apis/horizon/api-reference/resources/transactions), [test networks](https://developers.stellar.org/docs/networks).
