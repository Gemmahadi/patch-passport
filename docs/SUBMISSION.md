# Paste-ready draft for Robo (not submitted)

**Title:** Patch Passport: Same Name, Different Patch

**Short description:** A privacy-preserving integrity check for indie game releases. Two distinct Stellar Testnet accounts stamp the exact same file hash. Drop in a copy with one byte changed and see why the name alone proves nothing.

**Project description:** A player downloads a patch after a studio re-export. The filename has not changed, but did the tester actually see those bytes? Patch Passport gives each release a compact signed trail. The studio and tester publish one immutable digest each via Stellar manage_data operations. A browser hashes the patch locally and checks each historical transaction against its expected role and release. It needs no wallet to verify and does not upload the file. The demo deliberately pits two files with the same name and size against two real Testnet records. The authentic bytes pass, while the changed bytes fail without invalidating the recorded stamps. These are two controlled demo accounts, not independent human reviewers.

**How Stellar is used:** Native Testnet transactions with one manage_data operation per role. Horizon verifies transaction success, role source, release data key and raw SHA-256. The two confirmed hashes and ledger IDs are in README and in the product itself.

**60-second video:** 0–8s show the release and matching filenames → 8–22s show both role cards and open one ledger link → 22–38s choose Studio copy and then Re-exported copy → 38–50s drag a local download and point to no upload → 50–60s explain the trust boundary and show the live URL. Record from the final public HTTPS origin. No claim of a live site, human testers, or submission until confirmed.

**Required handoff inputs:** production HTTPS demo URL, repo URL, any official eligibility/verification fields, two real hashes in README. Replace placeholders; do not infer any registration status from the source bundle.
