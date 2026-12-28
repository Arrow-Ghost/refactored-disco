import type { Board, PressRect, Scene } from '../board/board';
import type { Method } from '../lib/catalogue';

interface Model { id: string; name: string; description: string; method: Method; status: string; url?: string; slug: string; industry: string }
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const data = JSON.parse($('data').textContent!) as { scenes: Scene[]; models: Record<string, Model>; methods: { name: Method; note: string }[] };
const root = document.documentElement, body = document.body;
const still = matchMedia('(prefers-reduced-motion: reduce)');
const wide = matchMedia('(min-width: 900px) and (min-aspect-ratio: 1/1)');
const sections = [...document.querySelectorAll<HTMLElement>('[data-scene]')];
const library = $('models'), plate = $<HTMLDialogElement>('plate');
let board: Board | undefined;
let tops: number[] = [];
let scene = -1;
let open: Model | undefined;
let opener: HTMLElement | null = null;

const methodIndex = (m: Method) => data.methods.findIndex((x) => x.name === m);
const clamp = (v: number) => Math.min(1, Math.max(0, v));

/* Scroll drives the scene, the page colours and where text presses the pins. */
const measure = () => { tops = sections.map((s) => s.getBoundingClientRect().top + scrollY); };
const setScene = (i: number) => {
  if (i === scene) return;
  scene = i;
  body.classList.toggle('in-world', i > 0);
  const p = data.scenes[i]!.palette;
  for (const k of ['deep', 'mid', 'tip', 'rim'] as const) root.style.setProperty(`--${k}`, p[k]);
  document.querySelector('meta[name=theme-color]')!.setAttribute('content', p.deep);
};
const read = () => {
  const vh = innerHeight, y = scrollY;
  let p = 0;
  for (let i = 1; i < tops.length; i++) p += clamp((y - (tops[i]! - vh)) / vh);
  setScene(Math.round(p));
  board?.setProgress(p);
  const lib = library.getBoundingClientRect();
  body.classList.toggle('in-library', lib.top < 72);
  return lib.top <= 0 && lib.bottom >= vh;
};
/* A light runs round the edge of the window: top middle at the start, clockwise, back to top middle at the end. */
const edge = $('edge'), sides = [...edge.querySelectorAll('i')], spark = edge.querySelector('b')!;
let run = 0, then = 0;
const trace = (now = 0) => {
  const pace = 1 - Math.exp(-Math.min(200, now - then) / 95);
  then = now;
  const w = edge.clientWidth, h = edge.clientHeight, end = Math.max(1, root.scrollHeight - innerHeight), to = clamp(scrollY / end);
  run = still.matches || Math.abs(to - run) < 0.0002 ? to : run + (to - run) * pace;
  let left = run * 2 * (w + h), x = w / 2, y = 0;
  [w / 2, h, w, h, w / 2].forEach((len, i) => {
    const part = Math.min(len, Math.max(0, left)), across = i % 2 === 0;
    sides[i]!.style.transform = across ? `scaleX(${part / len})` : `scaleY(${part / len})`;
    if (part > 0) { if (i === 0) x = w / 2 + part; if (i === 1) { x = w; y = part; } if (i === 2) { x = w - part; y = h; } if (i === 3) { x = 0; y = h - part; } if (i === 4) { x = part; y = 0; } }
    left -= len;
  });
  spark.style.transform = `translate(${x}px, ${y}px)`;
};
const place = () => {
  const vh = innerHeight, rects: (PressRect | null)[] = [];
  let best: DOMRect | null = null, most = 0;
  for (const i of [scene - 1, scene, scene + 1]) {
    const s = sections[i], copy = s?.querySelector<HTMLElement>('[data-press]');
    if (!s || !copy) continue;
    const b = s.getBoundingClientRect();
    let o = 1;
    if (wide.matches) o = Math.min(clamp((b.bottom / vh - 0.4) / 0.35), i === 0 ? 1 : clamp((0.6 - b.top / vh) / 0.35));
    copy.style.opacity = o === 1 ? '' : o.toFixed(3);
    const r = copy.getBoundingClientRect();
    const seen = Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0)) * (0.05 + o);
    if (seen > most) { most = seen; best = r; }
  }
  const pick = plate.open ? plate.querySelector('[data-press]')!.getBoundingClientRect() : best;
  rects.push(pick && { x: pick.x, y: pick.y, w: pick.width, h: pick.height });
  board?.setRects(rects);
};

/* Model details. Selecting one makes the pins act out its method. */
const show = (m: Model) => {
  open = m;
  $('plate-from').textContent = m.industry;
  $('plate-name').textContent = m.name;
  $('plate-text').textContent = m.description;
  $('plate-method').textContent = m.method;
  $('plate-status').textContent = m.status;
  $('plate-id').textContent = m.id;
  $('plate-note').textContent = data.methods[methodIndex(m.method)]!.note;
  const link = $<HTMLAnchorElement>('plate-open');
  link.hidden = !m.url;
  if (m.url) link.href = m.url;
  board?.setMethod(methodIndex(m.method));
  history.replaceState(null, '', `#${m.id}`);
  if (!plate.open) { plate.showModal(); body.classList.add('reading'); }
  plate.scrollTop = 0;
  $('plate-name').focus({ preventScroll: true });
};
const jump = (slug: string) => {
  const s = $(slug);
  measure();
  scrollTo({ top: s.getBoundingClientRect().top + scrollY + (wide.matches ? innerHeight * 0.2 : 0), behavior: 'instant' });
  read();
};
plate.addEventListener('close', () => {
  body.classList.remove('reading');
  board?.setMethod(-1);
  if (open) history.replaceState(null, '', `#${open.slug}`);
  const back = document.querySelector<HTMLElement>(`[data-model="${CSS.escape(open?.id ?? '')}"]`) ?? opener;
  open = undefined;
  back?.focus({ preventScroll: true });
  if (still.matches || !back) return;
});
$('plate-back').addEventListener('click', () => plate.close());
plate.addEventListener('click', (e) => { if (e.target === plate) plate.close(); });
plate.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowRight') step(1);
  if (e.key === 'ArrowLeft') step(-1);
});
const step = (d: number) => {
  if (!open) return;
  const set = Object.values(data.models).filter((m) => m.slug === open!.slug);
  show(set[(set.findIndex((m) => m.id === open!.id) + d + set.length) % set.length]!);
};
document.querySelectorAll<HTMLElement>('[data-step]').forEach((b) => b.addEventListener('click', () => step(Number(b.dataset.step))));
document.querySelectorAll<HTMLElement>('[data-model]').forEach((b) => {
  const m = data.models[b.dataset.model!]!;
  const on = () => board?.setMethod(methodIndex(m.method));
  const off = () => { if (!plate.open) board?.setMethod(-1); };
  b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') on(); });
  b.addEventListener('pointerleave', off);
  b.addEventListener('focus', () => { if (b.matches(':focus-visible')) on(); });
  b.addEventListener('blur', off);
  b.addEventListener('click', () => { opener = b; show(m); });
});
document.querySelectorAll<HTMLElement>('[data-open]').forEach((a) => a.addEventListener('click', (e) => {
  e.preventDefault();
  const m = data.models[a.dataset.open!]!;
  opener = a; jump(m.slug); show(m);
}));

/* Library filters */
const form = $<HTMLFormElement>('filters'), rows = [...document.querySelectorAll<HTMLElement>('#rows > li')];
const filter = () => {
  const f = new FormData(form), q = String(f.get('q')).trim().toLowerCase().split(/\s+/), ind = f.get('industry'), how = f.get('method');
  let n = 0;
  for (const r of rows) {
    const ok = (!ind || r.dataset.industry === ind) && (!how || r.dataset.method === how) && q.every((w) => r.dataset.text!.includes(w));
    r.hidden = !ok; if (ok) n++;
  }
  $('total').textContent = `${n} ${n === 1 ? 'model' : 'models'}`;
  $('clear').hidden = n === rows.length && q.join('') === '';
  $('none').hidden = n > 0;
  measure();
};
form.addEventListener('input', filter);
form.addEventListener('reset', () => setTimeout(filter));
form.addEventListener('submit', (e) => e.preventDefault());

/* Board */
measure(); read(); place(); trace();
const boot = async () => {
  try {
    const { Board } = await import('../board/board');
    board = new Board($<HTMLCanvasElement>('board'), data.scenes, { still: still.matches, coarse: matchMedia('(pointer: coarse)').matches });
  } catch (e) {
    console.warn('The 3D board could not start, showing the page without it.', e);
    body.classList.add('no-board');
    return;
  }
  measure(); read(); place();
  let size = `${innerWidth}x${innerHeight}`;
  addEventListener('resize', () => {
    measure(); read();
    // Phones change height as the address bar hides; only rebuild for real changes.
    const [w, h] = size.split('x').map(Number);
    if (innerWidth !== w || Math.abs(innerHeight - h!) > 140) { size = `${innerWidth}x${innerHeight}`; board!.resize(); }
  });
  addEventListener('pointermove', (e) => board!.point(e.clientX, e.clientY, !(e.target as Element).closest?.('.library')), { passive: true });
  addEventListener('pointerdown', (e) => board!.point(e.clientX, e.clientY, true), { passive: true });
  const lift = (e: PointerEvent) => { if (e.pointerType !== 'mouse') board!.point(e.clientX, e.clientY, false); };
  addEventListener('pointerup', lift); addEventListener('pointercancel', lift);
  document.documentElement.addEventListener('pointerleave', () => board!.point(innerWidth / 2, innerHeight / 2, false));
  const power = () => { document.hidden || covered ? board!.stop() : board!.start(); };
  let covered = false;
  addEventListener('scroll', () => { const c = read(); if (c !== covered) { covered = c; power(); } }, { passive: true });
  document.addEventListener('visibilitychange', power);
  const follow = (now: number) => { place(); trace(now); requestAnimationFrame(follow); };
  requestAnimationFrame(follow); power();
  requestAnimationFrame(() => body.classList.add('has-board'));
  if (import.meta.env.DEV) Object.assign(window, { pins: board, place });
};
addEventListener('scroll', () => { if (!board) { read(); place(); run = clamp(scrollY / Math.max(1, root.scrollHeight - innerHeight)); trace(); } }, { passive: true });
new ResizeObserver(measure).observe(body);
const hash = decodeURIComponent(location.hash.slice(1)), linked = data.models[hash];
if (linked) history.scrollRestoration = 'manual';
boot().then(async () => {
  if (!linked) return;
  // Wait for the browser's own scrolling to finish, or it can undo the jump.
  if (document.readyState !== 'complete') await new Promise((r) => addEventListener('load', r, { once: true }));
  requestAnimationFrame(() => { jump(linked.slug); show(linked); });
});
