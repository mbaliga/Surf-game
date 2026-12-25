// Writes the whole game into one HTML file that asks the network for nothing.
// node tools/bundle.mjs [out.html]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Script } from 'node:vm';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..'), out = resolve(process.argv[2] || resolve(root, 'dist/index.html'));
const seen = new Map(), order = [];
const names = s => s.split(',').map(x => x.trim()).filter(Boolean).map(x => { const [a, b] = x.split(/\s+as\s+/); return [a, b || a]; });

function load(file) {
  if (seen.has(file)) return seen.get(file); const id = 'm' + seen.size; seen.set(file, id);
  let s = readFileSync(file, 'utf8'); const pre = [], ex = []; const dep = p => load(resolve(dirname(file), p));
  if (file.includes('/vendor/')) {
    s = s.replace(/export\s*\{([^{}]*)\};?\s*$/, (_, l) => { for (const [a, b] of names(l)) ex.push([b, a]); return ''; });
    if (!ex.length) throw new Error('no export list in ' + file);
  } else {
    s = s.replace(/^import\s+\*\s+as\s+(\w+)\s+from\s+'([^']+)';?/gm, (_, n, p) => { pre.push(`const ${n}=${dep(p)};`); return ''; });
    s = s.replace(/^import\s+\{([^}]*)\}\s+from\s+'([^']+)';?/gm, (_, l, p) => { pre.push(`const {${names(l).map(([a, b]) => a === b ? a : a + ':' + b)}}=${dep(p)};`); return ''; });
    s = s.replace(/^export\s+(const|let|function|class)\s+(\w+)/gm, (_, k, n) => { ex.push([n, n]); return k + ' ' + n; });
    s = s.replace(/^export\s+\{([^}]*)\};?/gm, (_, l) => { for (const [a, b] of names(l)) ex.push([b, a]); return ''; });
    if (/^\s*(import|export)\s/m.test(s)) throw new Error('unhandled import or export in ' + relative(root, file));
  }
  order.push(`const ${id}=(()=>{${pre.join('')}\n${s}\nreturn {${ex.map(([n, v]) => `get ${n}(){return ${v}}`).join(',')}};})();`); return id;
}
load(resolve(root, 'src/main.js'));
const js = order.join('\n').replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
new Script(js);                                                  // stop here if it does not parse
const font = readFileSync(resolve(root, 'fonts/fredoka.woff2')).toString('base64');
const css = readFileSync(resolve(root, 'css/style.css'), 'utf8').replace('../fonts/fredoka.woff2', () => 'data:font/woff2;base64,' + font);
let html = readFileSync(resolve(root, 'index.html'), 'utf8');
html = html.replace(/<link rel="stylesheet"[^>]*>/, () => `<style>${css}</style>`).replace(/<script type="module"[^>]*><\/script>/, () => `<script>"use strict";\n${js}\n</script>`);
if (/(?:src|href)="(?!data:|#)/.test(html.replace(/<script>[\s\S]*<\/script>/, ''))) throw new Error('something still points outside the file');
mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, html); console.log(relative(process.cwd(), out), (html.length / 1024).toFixed(0) + ' KB');
