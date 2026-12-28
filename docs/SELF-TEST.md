# Verification record · 14 Dec 2026
Post-opening build. Local Node 24.24, Chromium 158, no user or mainnet wallet. Scripts do not deploy the site or submit an entry.

| Check | Outcome |
|---|---|
| `npm test` | 15/15 pass. Manifest pins roles and unique IDs; wrong role/account/operation/release/hash is rejected; unavailable Testnet proof is not a file mismatch; validates privacy request choices and sample delta. |
| `npm run verify:live` | Two successful historical Testnet operations from separate funded demo addresses. Studio ledger 6,248,132 / 16:05:13 UTC. Tester ledger 6,248,143 / 16:06:08 UTC. 161 bytes each and one byte differs. Original `match`; re-export `different`. |
| Chromium live check | Desktop 1440 px, actual Horizon transaction and operation responses via CORS. Open both public transaction records, click the original then altered sample, use a local file with renamed filename, and download the matching fixture. Four external requests from verifier, all GET to pinned Horizon proof URLs with no body. Choosing a disk file causes no network request. No uncaught page errors in the normal run. |
| Chromium 390 px | Touch-sized viewport without horizontal overflow. Simulated Horizon HTTP 503 shows proof unavailable and never reports mismatch, then returning to actual Horizon and clicking Recheck restores the correct mismatch. |
| Chromium wrong signer negative test | One intercepted operation response from real Horizon changed to the other role's account for a test only. Verifier shows invalid proof even with unchanged local file. No altered data was posted. |

Browser used the local static server with a trusted test network's CA installed in an isolated test profile; the source does not disable HTTPS checks. The fixture story and role labels are fictional; the two transaction records above are real Testnet history. Asset links and demo rendering tested locally, not a production domain. No user login, paid service, account change or submission by Dot. Browser screenshots are native captures of this run.

Evidence links are in README and the site. The source ZIP is a private project handoff; deploy only the site directory, not test screenshots or scripts. Re-run live proof at the eventual deploy URL; a future Testnet reset or service issue can invalidate availability.
