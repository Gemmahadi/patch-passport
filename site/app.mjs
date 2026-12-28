import { ROLES, checkRole, sha256, txUrl, validateManifest, verdict } from './proof.mjs';

const q = s => document.querySelector(s);
const by = id => document.getElementById(id);
const fields = {
  result: by('verdict'), title: by('verdict-title'), detail: by('verdict-detail'),
  retry: by('retry'), pick: by('patch-file'), drop: by('drop'),
  orig: by('original'), alt: by('reexport'), local: by('local-digest'),
  expected: by('expected-digest'), localLabel: by('local-label'), filename: by('filename')
};
let manifest, statuses = [], selected = null, busy = false, fileError = '';
let proofRun = 0, fileRun = 0, loading = false;
const probe = { state: 'checking', detail: 'Reading live Testnet' };

const copy = {
  checking: ['···','Reading Testnet proofs…','Verifying two historical manage_data operations.'],
  ready: ['✓','2 of 2 stamps verified','Choose a sample or a local file to compare its SHA-256.'],
  match: ['✓','Matches both stamps','These are the exact bytes recorded by the studio and tester demo accounts.'],
  different: ['!','Different bytes. Same name can fool you.','Both stamps are valid, but this file’s SHA-256 differs. Do not treat it as the stamped patch.'],
  invalid: ['!','Invalid passport evidence','At least one transaction did not match its pinned role or digest. No file verdict.'],
  unavailable: ['?','Proof temporarily unavailable','At least one Testnet proof could not be retrieved. This is not a file mismatch. Try Recheck Testnet.'],
  'file-error': ['!','Could not hash this file','Choose a smaller readable file.']
};

function show() {
  let state = verdict({ roles: statuses, digest: selected && { local:selected.digest, expected:manifest.digest }, fileError });
  if (busy && state === 'ready') state = 'hashing';
  const [symbol, title, detail] = state === 'hashing' ? ['···','Hashing on this device…','File bytes stay in this tab.'] : copy[state];
  fields.result.dataset.state = state;
  q('.result-icon').textContent = symbol;
  fields.title.textContent = title;
  fields.detail.textContent = state === 'file-error' ? fileError : detail;
  fields.localLabel.textContent = selected ? `Local SHA-256 · ${selected.name}` : 'Local SHA-256';
  fields.local.textContent = selected?.digest ?? (busy ? 'Calculating…' : 'Choose a file or sample');
}
function roleCard(role, r) {
  const el = by(role+'-stamp');
  const card = manifest.roles[role];
  el.dataset.state = r.state;
  el.querySelector('[data-role-status]').textContent =
    r.state === 'verified' ? 'Verified on Testnet' : r.detail ?? 'Pending';
  const text = el.querySelector('[data-account]');
  text.textContent = card.account.slice(0, 9) + '…' + card.account.slice(-6);
  text.title = card.account;
  const ledger = el.querySelector('[data-ledger]');
  ledger.textContent = r.ledger ? `Ledger #${r.ledger}` : '—';
  ledger.title = r.time ?? '';
  const link = el.querySelector('[data-proof-link]');
  link.href = txUrl(card.tx);
  link.hidden = false;
  link.setAttribute('aria-label', `Open ${role} Stellar Testnet transaction ${card.tx}`);
}
function setSample(kind) {
  fields.orig.setAttribute('aria-pressed', String(kind === 'original'));
  fields.alt.setAttribute('aria-pressed', String(kind === 'reexport'));
}
const errorText = err => err instanceof Error ? err.message : 'The file could not be read.';
function fail(err) { busy = false; selected = null; fileError = errorText(err); show(); }

async function recheck() {
  const run = ++proofRun;
  statuses = ROLES.map(() => probe);
  ROLES.forEach((role,i) => roleCard(role,statuses[i]));
  fields.retry.disabled = true;
  show();
  await Promise.all(ROLES.map(async (role,i) => {
    let result;
    try { result = await checkRole(manifest, role); }
    catch { result = { state:'unavailable', detail:'Could not validate the Testnet response.' }; }
    if (run !== proofRun) return;
    statuses[i] = result;
    roleCard(role,result);
    show();
  }));
  if (run === proofRun) fields.retry.disabled = false;
}

async function select(getFile, kind) {
  if (!manifest) return;
  const key = ++fileRun;
  busy = true;
  fileError = '';
  selected = null;
  setSample(kind);
  show();
  try {
    const file = await getFile();
    const digest = await sha256(file);
    if (key !== fileRun) return;
    selected = { name: file.name, digest };
    busy = false;
    show();
  } catch (err) { if (key === fileRun) fail(err); }
}
function sample(kind) {
  fields.pick.value = '';
  return select(async () => {
    const response = await fetch(`./demo/${kind}/night-market-042.patch`, { credentials:'same-origin', signal:AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error('Sample could not load. Try the download link or choose a local file.');
    return new File([await response.blob()], 'night-market-042.patch');
  }, kind);
}
fields.orig.addEventListener('click', () => sample('original'));
fields.alt.addEventListener('click', () => sample('reexport'));
fields.pick.addEventListener('change', () => {
  const f = fields.pick.files?.[0];
  if (f) void select(() => f);
});
for (const event of ['dragenter','dragover']) fields.drop.addEventListener(event, e => {
  if (!Array.from(e.dataTransfer?.types ?? []).includes('Files')) return;
  e.preventDefault(); fields.drop.classList.add('over');
});
fields.drop.addEventListener('dragleave', () => fields.drop.classList.remove('over'));
fields.drop.addEventListener('drop', e => {
  e.preventDefault(); fields.drop.classList.remove('over');
  const file = e.dataTransfer?.files?.[0];
  if (file) { fields.pick.value = ''; void select(() => file); }
});
fields.retry.addEventListener('click', () => manifest ? recheck() : boot());

async function boot() {
  if (loading) return;
  loading = true;
  fields.retry.disabled = true;
  fields.result.dataset.state = 'checking';
  fields.title.textContent = 'Loading the release passport…';
  fields.detail.textContent = 'No file is transmitted.';
  try {
    const response = await fetch('./passport.json', { cache:'no-store', signal:AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error('The bundled passport.json is missing.');
    manifest = validateManifest(await response.json());
    fields.filename.textContent = manifest.filename;
    fields.expected.textContent = manifest.digest;
    fields.pick.disabled = fields.orig.disabled = fields.alt.disabled = false;
    await recheck();
  } catch (err) {
    fields.result.dataset.state = 'unavailable';
    q('.result-icon').textContent = '?';
    fields.title.textContent = 'Passport unavailable';
    fields.detail.textContent = errorText(err);
    fields.retry.disabled = false;
  } finally { loading = false; }
}
void boot();
