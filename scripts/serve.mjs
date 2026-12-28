import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('../site/', import.meta.url)));
const port = Number(process.env.PORT || 4173);
const types = { '.html': 'text/html', '.css': 'text/css', '.mjs': 'text/javascript',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.patch': 'text/plain' };

createServer(async (req, res) => {
  function end(status, message) { res.writeHead(status, { 'Content-Type':'text/plain' }); res.end(message); }
  if (!['GET','HEAD'].includes(req.method)) return end(405, 'Method not allowed');
  let file;
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (path.includes('\0') || path.includes('\\')) return end(400,'Bad path');
    file = resolve(root, '.' + (path === '/' ? '/index.html' : path));
    if (!file.startsWith(root + sep)) return end(400, 'Bad path');
  } catch { return end(400, 'Bad path'); }
  const data = await stat(file).catch(() => null);
  if (!data?.isFile()) return end(404, 'Not found');
  res.writeHead(200, { 'Content-Type':(types[extname(file)] || 'application/octet-stream') + '; charset=utf-8',
    'Content-Length':data.size, 'X-Content-Type-Options':'nosniff', 'Cache-Control':'no-store' });
  if (req.method === 'HEAD') return res.end();
  createReadStream(file).on('error', () => res.destroy()).pipe(res);
}).listen(port, '127.0.0.1', () => console.log(`Patch Passport: http://127.0.0.1:${port}`));
