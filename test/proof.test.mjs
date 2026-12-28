import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { checkRole, HORIZON, MAX_BYTES, opName, opsUrl, PROTOCOL, sha256, txUrl, validateManifest, verdict } from '../site/proof.mjs';

const variants = () => ({ version:1, protocol:PROTOCOL, network:'testnet', release:'night-market-042', filename:'night-market-042.patch', digest:'01'.repeat(32),
  roles:{ studio:{ account:'G'+'A'.repeat(55), tx:'a'.repeat(64) }, tester:{ account:'G'+'B'.repeat(55), tx:'b'.repeat(64) } } });
const data = (m,role='studio') => {
  const r=m.roles[role];
  return {
    tx:{ hash:r.tx, successful:true, source_account:r.account, created_at:'2026-12-14T16:01:00Z', ledger:42, operation_count:1 },
    op:{ type:'manage_data', name:opName(m.release,role), value:Buffer.from(m.digest,'hex').toString('base64'),
      transaction_hash:r.tx, source_account:r.account, transaction_successful:true }
  };
};
function horizon(m,{t={},o={},status=200,throwNet=false,multi=false, requests=[]}={}) {
  const x=data(m);
  return async (url,opt) => {
    requests.push({url,opt});
    if(throwNet)throw new Error('network unreachable');
    if(status !== 200)return Response.json({}, {status});
    return Response.json(url.includes('/operations')?{_embedded:{records:multi?[x.op,x.op]:[{...x.op,...o}]}}:{...x.tx,...t});
  };
}
test('accepts only versioned Testnet passport',()=>{ assert.equal(validateManifest(variants()).network,'testnet');
  const invalid=variants();invalid.network='mainnet';assert.throws(()=>validateManifest(invalid), /Testnet/); });
test('rejects duplicate addresses',()=>{ const m=variants();m.roles.tester.account=m.roles.studio.account;assert.throws(()=>validateManifest(m),/distinct/); });
test('rejects duplicate txs',()=>{ const m=variants();m.roles.tester.tx=m.roles.studio.tx;assert.throws(()=>validateManifest(m),/distinct/); });
test('rejects injected URLs and names',()=>{ const m=variants();m.roles.studio.tx='https://example.org';assert.throws(()=>validateManifest(m),/malformed/);
  assert.throws(()=>txUrl('../../admin'));assert.throws(()=>validateManifest({...variants(),release:'../secret'})); });
test('only fixed Horizon read URLs, no upload or credentials',async()=>{ const m=variants(),requests=[];
  assert.equal((await checkRole(m,'studio',{fetcher:horizon(m,{requests})})).state,'verified');
  assert.deepEqual(requests.map(q=>q.url),[txUrl(m.roles.studio.tx),opsUrl(m.roles.studio.tx)]);
  assert.ok(requests.every(q=>q.url.startsWith(HORIZON) && q.opt.method==='GET' && q.opt.credentials==='omit' && q.opt.body===undefined)); });
test('rejects transaction from unknown account',async()=>{const m=variants();assert.equal((await checkRole(m,'studio',{fetcher:horizon(m,{t:{source_account:m.roles.tester.account}})})).state,'invalid');});
test('rejects op from unknown account',async()=>{const m=variants();assert.equal((await checkRole(m,'studio',{fetcher:horizon(m,{o:{source_account:m.roles.tester.account}})})).state,'invalid');});
test('rejects failed tx or success-mismatch',async()=>{const m=variants();for(const opts of [{t:{successful:false}},{o:{transaction_successful:false}},{o:{transaction_hash:m.roles.tester.tx}}])
  assert.equal((await checkRole(m,'studio',{fetcher:horizon(m,opts)})).state,'invalid');});
test('rejects wrong release, role or data value',async()=>{const m=variants();for(const o of [{name:opName(m.release,'tester')},{name:opName('wrong','studio')},{value:'AAAA'},{value:Buffer.alloc(32,9).toString('base64')}])
  assert.equal((await checkRole(m,'studio',{fetcher:horizon(m,{o})})).state,'invalid');});
test('rejects extra actions or wrong op type',async()=>{const m=variants();for(const opts of [{multi:true},{o:{type:'payment'}},{t:{operation_count:2}}])
  assert.equal((await checkRole(m,'studio',{fetcher:horizon(m,opts)})).state,'invalid');});
test('unavailable history and outage never produce file mismatch',async()=>{const m=variants();for(const opts of [{status:404},{status:410},{status:503},{status:429},{throwNet:true}]){
  const r=await checkRole(m,'studio',{fetcher:horizon(m,opts)});assert.equal(r.state,'unavailable');
  assert.equal(verdict({roles:[r,{state:'verified'}],digest:{local:'00',expected:'11'}}),'unavailable'); }});
test('requires both roles; diverging proofs invalidate passport',()=>{ const ok={state:'verified'};
  assert.equal(verdict({roles:[ok]}),'checking');assert.equal(verdict({roles:[ok,ok]}),'ready');
  assert.equal(verdict({roles:[ok,{state:'invalid'}],digest:{local:'ff',expected:'ff'}}),'invalid');});
test('compares byte digests only after verification',()=>{ const roles=[{state:'verified'},{state:'verified'}];
  assert.equal(verdict({roles,digest:{local:'cc',expected:'cc'}}),'match');
  assert.equal(verdict({roles,digest:{local:'cd',expected:'cc'}}),'different');
  assert.equal(verdict({roles,fileError:'cannot read'}),'file-error'); });
test('known SHA-256 vector and max file limit',async()=>{assert.equal(await sha256(new Blob(['abc'])),'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  const big = new Blob([]);Object.defineProperty(big,'size',{value:MAX_BYTES+1});await assert.rejects(sha256(big),/64 MiB/);});
test('real local demos use identical filename and length but differ by exactly one byte',async()=>{
  const a=await readFile(new URL('../site/demo/original/night-market-042.patch',import.meta.url));
  const b=await readFile(new URL('../site/demo/reexport/night-market-042.patch',import.meta.url));
  assert.equal(a.length,b.length);assert.equal(a.reduce((n,byte,i)=>n+(byte!==b[i]),0),1);
  assert.notEqual(await sha256(new Blob([a])),await sha256(new Blob([b])));
});
