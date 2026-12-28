import { readFile } from 'node:fs/promises';
import { ROLES, checkRole, sha256, txUrl, validateManifest, verdict } from '../site/proof.mjs';

const read = relative => readFile(new URL(relative, import.meta.url));
const manifest = validateManifest(JSON.parse(await read('../site/passport.json')));
const result = await Promise.all(ROLES.map(role => checkRole(manifest,role,{ms:20000})));
result.forEach((r,i) => console.log(ROLES[i], r, txUrl(manifest.roles[ROLES[i]].tx)));
const files = await Promise.all(['original','reexport'].map(dir => read(`../site/demo/${dir}/night-market-042.patch`)));
const [a,b] = await Promise.all(files.map(buf=>sha256(new Blob([buf]))));
const deltas = files[0].length === files[1].length ? files[0].reduce((n,b,i)=>n+(b!==files[1][i]),0) : -1;
const vs = [a,b].map(local=>verdict({roles:result,digest:{local,expected:manifest.digest}}));
console.log(JSON.stringify({sameFilename:true,bytes:files.map(x=>x.length),changedBytes:deltas,original:a,reexport:b,verdicts:vs},null,2));
if (vs[0] !== 'match' || vs[1] !== 'different' || deltas !== 1) process.exitCode = 1;
