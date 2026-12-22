// Just enough of a browser page to run the whole game without a screen.
class El {
  constructor(tag) { this.tag = tag; this.children = []; this.dataset = {}; this.style = { setProperty() {} }; this.attrs = {}; this.cls = new Set(); this.on = {}; this.html = ''; this.id = ''; this.parentNode = null; const c = this.cls; this.classList = { add: x => c.add(x), remove: x => c.delete(x), contains: x => c.has(x), toggle: (x, f) => { const y = f === undefined ? !c.has(x) : !!f; y ? c.add(x) : c.delete(x); return y; } }; }
  set className(v) { this.cls.clear(); for (const x of v.split(' ')) if (x) this.cls.add(x); } get className() { return [...this.cls].join(' '); }
  set innerHTML(v) { this.html = v; this.children = [...v.matchAll(/<(\w+)([^>]*)>/g)].filter(m => !['b', 'path'].includes(m[1])).map(m => { const e = new El(m[1]); e.id = (/id="(\w+)"/.exec(m[2]) || [])[1] || ''; e.parentNode = this; return e; }); } get innerHTML() { return this.html; }
  set textContent(v) { this.html = v; } get textContent() { return this.html.replace(/<[^>]*>/g, '') + this.children.filter(c => c.html).map(c => c.textContent).join(''); }
  append(...k) { for (const x of k) { const e = x instanceof El ? x : Object.assign(new El('t'), { html: String(x) }); e.parentNode = this; this.children.push(e); } }
  replaceChildren(...k) { this.children = []; this.html = ''; this.append(...k); } remove() { if (this.parentNode) this.parentNode.children = this.parentNode.children.filter(c => c !== this); }
  get firstChild() { return this.children[0]; } get lastChild() { return this.children.at(-1); } get firstElementChild() { return this.children[0]; } get lastElementChild() { return this.children.at(-1); }
  setAttribute(k, v) { this.attrs[k] = v; } matches() { return false; } addEventListener(t, f) { (this.on[t] ||= []).push(f); } fire(t, e) { for (const f of this.on[t] || []) f({ preventDefault() {}, ...e }); } setPointerCapture() {}
  all() { return this.children.flatMap(c => [c, ...c.all()]); } querySelectorAll(q) { const c = q.replace('.', ''); return this.all().filter(e => e.cls.has(c)); } querySelector(q) { return this.querySelectorAll(q)[0]; }
  getContext() { const grad = { addColorStop() {} }; return new Proxy({}, { get: (t, k) => k in t ? t[k] : () => grad, set: (t, k, v) => { t[k] = v; return true; } }); }
}
const body = new El('body'), ui = new El('div'), sea = new El('canvas'); ui.id = 'ui'; sea.id = 'sea'; body.append(sea, ui);
const store = new Map();
Object.assign(globalThis, {
  document: { body, hidden: false, createElement: t => new El(t), getElementById: id => body.all().find(e => e.id === id), addEventListener() {} }, window: globalThis, innerWidth: 412, innerHeight: 892, devicePixelRatio: 2, addEventListener() {}, removeEventListener() {},
  matchMedia: () => ({ matches: false }), localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), clear: () => store.clear() }, requestAnimationFrame: () => 0
});
export { ui, sea, El };
export const renderer = { info: { render: {} }, setPixelRatio() {}, setSize() {}, render() {} };
