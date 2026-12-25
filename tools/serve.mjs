// Tiny static server for trying the game in a browser: node tools/serve.mjs [port]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..'), T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
export function serve(port = 8080) {
  return new Promise(ok => { const s = createServer(async (q, r) => { let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p === '/') p = '/index.html'; const f = resolve(root, '.' + p); if (!f.startsWith(root + sep)) { r.writeHead(403).end(); return; } try { const b = await readFile(f); r.writeHead(200, { 'content-type': T[extname(f)] || 'application/octet-stream' }).end(b); } catch { r.writeHead(404).end(); } }); s.listen(port, () => ok(s)); });
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const p = +process.argv[2] || 8080; await serve(p); console.log('http://localhost:' + p); }
