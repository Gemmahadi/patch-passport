import { BASE_FEE, Horizon, Keypair, Networks, Operation, TransactionBuilder } from '@stellar/stellar-sdk';
import { createHash } from 'node:crypto';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { HORIZON, PROTOCOL, opName, validateManifest, checkRole, txUrl } from '../site/proof.mjs';

const reuse = process.argv[3] === '--reuse-studio' ? process.argv[4] : undefined;
if (process.argv[2] !== '--publish-fictional-digest' ||
    !(process.argv.length === 3 || (process.argv.length === 5 && /^[0-9a-f]{64}$/.test(reuse ?? '')))) {
  console.error('This seed tool creates two disposable TESTNET accounts and publishes only the checked-in fictional patch digest.\nUse: npm run seed:testnet -- --publish-fictional-digest');
  process.exit(2);
}
const base = new URL('../site/', import.meta.url);
const path = new URL('passport.json', base);
const sample = new URL('demo/original/night-market-042.patch', base);
const changed = new URL('demo/reexport/night-market-042.patch', base);
const file = await readFile(sample);
const alt = await readFile(changed);
if (file.length !== alt.length || file.reduce((n, b, i) => n + (b !== alt[i]), 0) !== 1) throw new Error('Fixture contract changed');
const digest = createHash('sha256').update(file).digest('hex');
const release = 'night-market-042';
const server = new Horizon.Server(HORIZON);
const roles = ['studio', 'tester'];
const keys = roles.map(() => Keypair.random());
const proofs = {};

async function fund(publicKey) {
  const req = await fetch(`https://friendbot.stellar.org/?addr=${publicKey}`, {
    redirect: 'error', signal: AbortSignal.timeout(35000)
  });
  if (!req.ok) throw new Error(`Friendbot status ${req.status}; no real funds will be used.`);
  await req.arrayBuffer();
}
async function lookup(publicKey) {
  for (let n = 0; n < 6; n++) {
    try { return await server.loadAccount(publicKey); }
    catch (err) { if (n === 5) throw err; await new Promise(r => setTimeout(r, 1500)); }
  }
}
try {
  for (const [i, role] of roles.entries()) {
    const key = keys[i];
    const account = key.publicKey();
    if (role === 'studio' && reuse) {
      const response = await fetch(txUrl(reuse), { redirect:'error', signal:AbortSignal.timeout(30000) });
      if (!response.ok) throw new Error('Cannot recover specified Studio transaction');
      const entry = await response.json();
      proofs.studio = { account: entry.source_account, tx: reuse };
      const probe = validateManifest({ version:1, protocol:PROTOCOL, network:'testnet', release,
        filename:'night-market-042.patch', digest, roles:{ studio:proofs.studio, tester:{account:keys[1].publicKey(),tx:'0'.repeat(64)} } });
      const readback = await checkRole(probe, role, { ms:35000 });
      if (readback.state !== 'verified') throw new Error('Studio transaction rejected: '+readback.detail);
      console.log('Reused verified Studio proof: ' + txUrl(reuse));
      continue;
    }
    await fund(account);
    const source = await lookup(account);
    const tx = new TransactionBuilder(source, { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
      .addOperation(Operation.manageData({ name: opName(release, role), value: Buffer.from(digest, 'hex') }))
      .setTimeout(90)
      .build();
    tx.sign(key);
    const hash = Buffer.from(tx.hash()).toString('hex');
    console.log(`Submitting ${role} (Testnet only): ${hash}`);
    const response = await fetch(`${HORIZON}/transactions`, {
      method: 'POST', headers: { Accept: 'application/json' },
      body: new URLSearchParams({ tx: tx.toEnvelope().toXdr('base64') }),
      redirect: 'error', signal: AbortSignal.timeout(50000)
    });
    let result;
    try { result = await response.json(); }
    catch { throw new Error(`Horizon submit HTTP ${response.status}: no JSON. Verify submitted hash before retrying.`); }
    if ((!response.ok && response.status !== 504) || result.successful === false ||
        (typeof result.hash === 'string' && result.hash !== hash)) {
      const code = result?.extras?.result_codes?.transaction;
      throw new Error(`Horizon submit HTTP ${response.status}${code ? ': '+code : ''}. Verify submitted hash before retrying.`);
    }
    proofs[role] = { account, tx: hash };
    console.log(`${role}: ${HORIZON}/transactions/${hash}`);
  }
  const record = validateManifest({ version: 1, protocol: PROTOCOL, network: 'testnet', release, filename: 'night-market-042.patch', digest, roles: proofs });
  const results = await Promise.all(roles.map(role => checkRole(record, role, { ms: 35000 })));
  if (!results.every(result => result.state === 'verified')) throw new Error(`Horizon readback failed: ${results.map(r => r.detail ?? r.state).join('; ')}`);
  const temporary = new URL('passport.json.tmp', base);
  await writeFile(temporary, JSON.stringify(record, null, 2) + '\n', { flag: 'w' });
  await rename(temporary, path);
  console.log('Verified live and saved ' + fileURLToPath(path));
} catch (err) {
  // Never dump SDK errors or key material; only public links above and a brief safe message.
  console.error('Testnet seeding stopped. Existing passport.json not replaced. ' + (err?.message ?? 'Unknown error'));
  process.exitCode = 1;
}
