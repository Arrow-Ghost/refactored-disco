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
  document.querySelectorAll<HTMLElement>('[data-rail]').forEach((a) => {
    if (Number(a.dataset.rail) === i) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
  });
  railLabel();
};
const railLabel = (el?: HTMLElement | null) => {
  $('rail-label').textContent = (el ?? document.querySelector<HTMLElement>('[data-rail][aria-current]'))?.dataset.label ?? 'Jump to an industry';
};
const read = () => {
  const vh = innerHeight, y = scrollY;
  let p = 0;
  for (let i = 1; i < tops.length; i++) p += clamp((y - (tops[i]! - vh)) / vh);
  setScene(Math.round(p));
  board?.setProgress(p);
  const lib = library.getBoundingClientRect();
  body.classList.toggle('in-library', lib.top < vh * 0.85 && lib.bottom > vh * 0.35);
  return lib.top <= 0 && lib.bottom >= vh;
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

/* Rail */
document.querySelectorAll<HTMLElement>('[data-rail]').forEach((a) => {
  a.addEventListener('pointerenter', () => railLabel(a)); a.addEventListener('pointerleave', () => railLabel());
  a.addEventListener('focus', () => railLabel(a)); a.addEventListener('blur', () => railLabel());
});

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

/* Camera */
const cam = $<HTMLButtonElement>('camera'), note = $('camera-note');
let stream: MediaStream | undefined;
const stopCamera = () => {
  stream?.getTracks().forEach((t) => t.stop()); stream = undefined;
  board?.setVideo(); cam.textContent = 'Turn on camera'; cam.setAttribute('aria-pressed', 'false');
};
cam.addEventListener('click', async () => {
  if (stream) { stopCamera(); note.textContent = ''; return; }
  if (!board || !navigator.mediaDevices?.getUserMedia) { note.textContent = 'This browser can’t show the camera on the board. Try a recent version of Chrome, Edge, Firefox or Safari.'; return; }
  note.textContent = 'Waiting for permission to use the camera.';
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 } }, audio: false });
    const v = Object.assign(document.createElement('video'), { muted: true, playsInline: true, srcObject: stream });
    await v.play();
    board.setVideo(v);
    cam.textContent = 'Turn off camera'; cam.setAttribute('aria-pressed', 'true');
    note.textContent = 'Move closer to a lamp or window for a clearer shape.';
  } catch (e) {
    stopCamera();
    note.textContent = (e as Error).name === 'NotAllowedError' ? 'The camera is blocked. Allow it in your browser’s site settings, then try again.' : 'No camera was found. Connect one, then try again.';
  }
});
new IntersectionObserver(([e]) => { if (!e!.isIntersecting && stream) stopCamera(); }).observe($('you'));

/* Board */
measure(); read(); place();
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
  const run = () => { document.hidden || covered ? board!.stop() : board!.start(); };
  let covered = false;
  addEventListener('scroll', () => { const c = read(); if (c !== covered) { covered = c; run(); } }, { passive: true });
  document.addEventListener('visibilitychange', run);
  const follow = () => { place(); requestAnimationFrame(follow); };
  follow(); run();
  requestAnimationFrame(() => body.classList.add('has-board'));
  if (import.meta.env.DEV) Object.assign(window, { pins: board, place });
};
addEventListener('scroll', () => { if (!board) { read(); place(); } }, { passive: true });
new ResizeObserver(measure).observe(body);
const hash = decodeURIComponent(location.hash.slice(1)), linked = data.models[hash];
boot().then(() => { if (linked) { jump(linked.slug); show(linked); } });
