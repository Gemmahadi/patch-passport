export const HORIZON = 'https://horizon-testnet.stellar.org';
export const PROTOCOL = 'patch-passport:v1';
export const ROLES = Object.freeze(['studio','tester']);
export const MAX_BYTES = 64 * 1024 * 1024;
const hex = /^[0-9a-f]{64}$/;
const account = /^G[A-Z2-7]{55}$/;
const slug = /^[a-z0-9][a-z0-9-]{2,23}$/;
const filename = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,95}$/;
export const opName = (release, role) => `passport:${release}:${role}:v1`;
export const txUrl = (hash) => {
  if (!hex.test(hash ?? '')) throw new Error('Malformed transaction hash');
  return `${HORIZON}/transactions/${hash}`;
};
export const opsUrl = (hash) => txUrl(hash) + '/operations?limit=2';

export class PassportError extends Error {}
export function validateManifest(o) {
  if (o?.version !== 1 || o.protocol !== PROTOCOL || o.network !== 'testnet' ||
      typeof o.release !== 'string' || !slug.test(o.release) ||
      typeof o.filename !== 'string' || !filename.test(o.filename) ||
      typeof o.digest !== 'string' || !hex.test(o.digest)) {
    throw new PassportError('Expected a Patch Passport v1 Testnet manifest with a valid release, file name and SHA-256.');
  }
  const roles = Object.fromEntries(ROLES.map(role => {
    const r = o.roles?.[role];
    if (typeof r?.account !== 'string' || !account.test(r.account) ||
        typeof r.tx !== 'string' || !hex.test(r.tx)) {
      throw new PassportError(`Missing or malformed ${role} account or transaction hash.`);
    }
    return [role, Object.freeze({ account: r.account, tx: r.tx })];
  }));
  if (roles.studio.account === roles.tester.account || roles.studio.tx === roles.tester.tx) {
    throw new PassportError('Studio and tester must have distinct addresses and transactions.');
  }
  return Object.freeze({ version: 1, protocol: PROTOCOL, network: 'testnet', release: o.release,
    filename: o.filename, digest: o.digest, roles: Object.freeze(roles) });
}

export function bytesHex(bytes) {
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}
function valueHex(value) {
  try {
    if (typeof value !== 'string' || !/^[A-Za-z0-9+/]{43}=$/.test(value)) return '';
    const binary = atob(value);
    return binary.length === 32 ? bytesHex(Uint8Array.from(binary, c => c.charCodeAt(0))) : '';
  } catch { return ''; }
}
export async function sha256(blob) {
  if (!(blob instanceof Blob)) throw new Error('Choose a local file first.');
  if (blob.size > MAX_BYTES) throw new Error('This verifier accepts files up to 64 MiB. No file was uploaded.');
  if (!globalThis.crypto?.subtle) throw new Error('Open this app on HTTPS or localhost for local hashing.');
  return bytesHex(new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())));
}

async function getJson(url, fetcher, signal) {
  try {
    const r = await fetcher(url, { method: 'GET', headers: { Accept: 'application/json' },
      cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', signal });
    if (!r.ok) {
      const note = r.status === 410 ? 'history unavailable' : r.status === 503 ? 'service or history unavailable' :
        r.status === 404 ? 'transaction not found on Testnet' : 'request unavailable';
      return { state: 'unavailable', detail: `Horizon ${r.status}: ${note}.` };
    }
    return { data: await r.json() };
  } catch {
    return { state: 'unavailable', detail: 'Could not reach or read Stellar Testnet. Retry when online.' };
  }
}
const invalid = detail => ({ state: 'invalid', detail });

export async function checkRole(manifest, role, { fetcher = globalThis.fetch, ms = 15000 } = {}) {
  if (!ROLES.includes(role)) throw new Error('Unknown role');
  const m = validateManifest(manifest);
  const proof = m.roles[role];
  const signal = AbortSignal.timeout(ms);
  const [tx, ops] = await Promise.all([
    getJson(txUrl(proof.tx), fetcher, signal),
    getJson(opsUrl(proof.tx), fetcher, signal)
  ]);
  if (tx.state || ops.state) return tx.state ? tx : ops;
  const t = tx.data, records = ops.data?._embedded?.records;
  if (t?.hash !== proof.tx || t.successful !== true) return invalid('Missing successful transaction with this hash.');
  if (t.source_account !== proof.account) return invalid('Transaction source is not the pinned role address.');
  if (t.operation_count !== 1 || !Array.isArray(records) || records.length !== 1) return invalid('Expected a one-operation passport transaction.');
  const o = records[0];
  if (o?.type !== 'manage_data' || o.transaction_hash !== proof.tx || o.transaction_successful !== true)
    return invalid('Expected a successful manage_data operation from that transaction.');
  if (o.source_account !== proof.account) return invalid('Operation source is not the pinned role address.');
  if (o.name !== opName(m.release, role)) return invalid('On-chain key does not match this release and role.');
  if (valueHex(o.value) !== m.digest) return invalid('On-chain SHA-256 does not match the passport.');
  if (!Number.isSafeInteger(t.ledger) || t.ledger < 1 || !Number.isFinite(Date.parse(t.created_at)))
    return invalid('Transaction is missing its ledger or timestamp.');
  return { state: 'verified', ledger: t.ledger, time: t.created_at };
}

export function verdict({ roles, digest, fileError = '' }) {
  if (roles.some(r => r.state === 'invalid')) return 'invalid';
  if (roles.some(r => r.state === 'unavailable')) return 'unavailable';
  if (roles.length !== 2 || roles.some(r => r.state !== 'verified')) return 'checking';
  if (fileError) return 'file-error';
  if (!digest) return 'ready';
  return digest.local === digest.expected ? 'match' : 'different';
}
