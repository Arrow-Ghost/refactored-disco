import * as THREE from 'three';
import type { Palette, Shape } from '../lib/catalogue';
import { lightFrag, pinFrag, pinVert, screenVert, simFrag } from './shaders';
import { RELIEFS, reliefTime, type Relief } from './shapes';

export interface Scene {
  palette: Palette;
  shape?: Shape;
  /** Words raised in the pins instead of an object. A line break stacks them on tall screens. */
  words?: string;
}
interface Pose { yaw: number; pitch: number; far: number }
export interface PressRect { x: number; y: number; w: number; h: number }

const FOV = 32;
const TAU = Math.PI * 2;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (v: number) => v * v * (3 - 2 * v);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

const POSES: Pose[] = [
  { yaw: -0.1, pitch: 0.2, far: 1.02 },
  { yaw: 0.26, pitch: 0.3, far: 1 },
  { yaw: -0.2, pitch: 0.42, far: 0.98 },
  { yaw: 0.2, pitch: 0.16, far: 0.98 },
  { yaw: -0.28, pitch: 0.3, far: 0.98 },
  { yaw: 0.16, pitch: 0.46, far: 0.98 },
  { yaw: 0.3, pitch: 0.24, far: 1.02 },
  { yaw: -0.22, pitch: 0.4, far: 1.04 },
  { yaw: 0.24, pitch: 0.2, far: 1 },
  { yaw: -0.26, pitch: 0.26, far: 0.98 },
  { yaw: 0.22, pitch: 0.3, far: 1 },
];

export class Board {
  private gl: THREE.WebGLRenderer;
  private camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 400);
  private pinScene = new THREE.Scene();
  private hidden = new THREE.Scene();
  private hiddenCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 60);
  private quadScene = new THREE.Scene();
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private flat = new THREE.Camera();
  private state!: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  private height!: THREE.WebGLRenderTarget;
  private light!: THREE.WebGLRenderTarget;
  private pins?: THREE.Mesh;
  private sim: THREE.ShaderMaterial;
  private lit: THREE.ShaderMaterial;
  private skin: THREE.ShaderMaterial;
  private textCanvas = document.createElement('canvas');
  private text = new THREE.CanvasTexture(this.textCanvas);
  private reliefs = new Map<Shape, Relief>();
  private anchor = new THREE.Vector3(0, 0, 1);
  private view = { w: 1, h: 1, tall: false };
  private cam?: Record<'yaw' | 'pitch' | 'D' | 'tx' | 'ty' | 'roll' | 'haze', number>;
  private raf = 0;
  private last = 0;
  private time = 0;
  private opening = 0;
  private current = -1;
  private targetP = 0;
  private p = 0;
  private wave = 999;
  private waveMix = 999;
  private pointer = { x: 0, y: 0, on: 0, press: 0, nx: 0, ny: 0, px: 0, py: 0 };
  private at = new THREE.Vector2(999, 999);
  private methodOn = false;
  private slow = 0;
  private seen = 0;
  private ratio: number;
  private budget: number;
  private ray = new THREE.Raycaster();
  private plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.8);

  constructor(private canvas: HTMLCanvasElement, private scenes: Scene[], private opts: { still: boolean; coarse: boolean }) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.gl.autoClear = false;
    this.ratio = Math.min(devicePixelRatio || 1, 1.75);
    this.budget = this.pinBudget();
    this.quadScene.add(this.quad);
    this.quad.frustumCulled = false;
    const grid = { value: new THREE.Vector2(1, 1) }, pitch = { value: 0.1 }, waveAt = { value: new THREE.Vector2() };
    const v4 = () => new THREE.Vector4();

    this.sim = new THREE.ShaderMaterial({
      vertexShader: screenVert, fragmentShader: simFrag, depthTest: false, depthWrite: false,
      uniforms: {
        uGrid: grid, uPitch: pitch, uWaveAt: waveAt,
        tPrev: { value: null }, tHeight: { value: null }, tText: { value: this.text },
        uBoard: { value: new THREE.Vector2() }, uPointer: { value: this.at }, uObject: { value: this.anchor },
        uRect: { value: [v4(), v4()] }, uViewProj: { value: new THREE.Matrix4() },
        uScreen: { value: new THREE.Vector2() }, uTime: { value: 0 }, uDt: { value: 0 }, uPress: { value: 0 }, uText: { value: 0 },
        uMethodAmt: { value: 0 }, uMethod: { value: 0 }, uWave: { value: 999 }, uWaveAmp: { value: 0 },
        uCalm: { value: opts.still ? 0 : 1 },
      },
    });
    this.lit = new THREE.ShaderMaterial({
      vertexShader: screenVert, fragmentShader: lightFrag, depthTest: false, depthWrite: false,
      uniforms: { uGrid: grid, uPitch: pitch, tState: { value: null }, uSun: { value: new THREE.Vector2() } },
    });
    const colours = (p: Palette) => [p.deep, p.mid, p.tip, p.rim].map((c) => new THREE.Color(c));
    const first = scenes[0]!.palette;
    this.skin = new THREE.ShaderMaterial({
      vertexShader: pinVert, fragmentShader: pinFrag,
      uniforms: {
        uGrid: grid, uPitch: pitch, uWaveAt: waveAt, tState: { value: null }, tLight: { value: null }, uWaveMix: { value: 999 },
        uA: { value: colours(first) }, uB: { value: colours(first) },
        uSunDir: { value: new THREE.Vector3() }, uRimDir: { value: new THREE.Vector3() }, uFocus: { value: new THREE.Vector3() }, uWindow: { value: new THREE.Vector3(0, 0, 1) },
        uFog: { value: new THREE.Vector2(1, 2) },
      },
    });
    this.resize();
    document.fonts.load('800 100px "Sofia Sans Extra Condensed Variable"').then(() => this.drawWords(), () => this.drawWords());
  }

  /** How many pins this device should start with. `loop` lowers it if frames run long. */
  private pinBudget() {
    const g = this.gl.getContext(), info = g.getExtension('WEBGL_debug_renderer_info');
    const gpu = String(info ? g.getParameter(info.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER));
    const cores = navigator.hardwareConcurrency || 4, memory = (navigator as { deviceMemory?: number }).deviceMemory ?? 8;
    if (this.opts.coarse) return cores <= 4 || memory <= 3 ? 14000 : Math.min(innerWidth, innerHeight) > 700 ? 30000 : 23000;
    if (/RTX|GTX|Radeon (RX|Pro)|Apple M\d|Arc/i.test(gpu)) return 46000;
    return cores <= 4 ? 22000 : 32000;
  }

  /** Lay the board out again for the window's shape. */
  resize() {
    const w = innerWidth, h = Math.max(1, this.canvas.clientHeight || innerHeight);
    const a = w / h, tall = a < 0.95;
    this.gl.setPixelRatio(this.ratio);
    this.gl.setSize(w, h, false);
    this.camera.aspect = a;
    this.camera.updateProjectionMatrix();
    const H = tall ? 9.6 / a : a > 1.35 ? 14 : 18.9 / a, W = H * a;
    this.view = { w: W, h: H, tall };

    const size = tall ? Math.min(W * 0.84, H * 0.4) : Math.min(H * 0.7, W * 0.42);
    this.anchor.set(tall ? 0 : W * 0.215, tall ? H * 0.235 : 0.1, size / 8.4);
    const bw = W * (tall ? 1.55 : 1.5), bh = H * 1.62;
    const count = this.budget;
    const pitch = Math.sqrt((bw * bh) / count / 0.866);
    const cols = Math.ceil(bw / pitch), rows = Math.ceil(bh / (pitch * 0.866));
    const u = this.sim.uniforms;
    if (u.uGrid!.value.x !== cols || u.uGrid!.value.y !== rows) this.build(cols, rows);
    u.uPitch!.value = pitch;
    u.uBoard!.value.set(cols * pitch, rows * pitch * 0.866);
    u.uScreen!.value.set(w, h);
    const b = u.uBoard!.value;
    Object.assign(this.hiddenCam, { left: -b.x / 2, right: b.x / 2, top: b.y / 2, bottom: -b.y / 2 });
    this.hiddenCam.position.z = 30;
    this.hiddenCam.updateProjectionMatrix();
    for (const r of this.reliefs.values()) this.place(r);
    this.drawWords();
  }

  private build(cols: number, rows: number) {
    const opt = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter } as const;
    this.state?.forEach((s) => s.dispose());
    this.light?.dispose(); this.height?.dispose(); this.pins?.geometry.dispose();
    this.state = [new THREE.WebGLRenderTarget(cols, rows, opt), new THREE.WebGLRenderTarget(cols, rows, opt)];
    this.light = new THREE.WebGLRenderTarget(cols, rows, opt);
    this.height = new THREE.WebGLRenderTarget(cols * 2, rows * 2, { ...opt, depthBuffer: true });
    this.sim.uniforms.uGrid!.value.set(cols, rows);

    // One pin: an open tube with a domed cap. z is measured from the tip, in pin widths.
    const sides = 6, pos: number[] = [], nor: number[] = [], top: number[] = [], idx: number[] = [];
    // Tilted normals at the rim make the flat cap shade like a dome, which keeps each pin to 18 triangles.
    const rings: [number, number, number, number][] = [[1, 0, 0, 0], [1, -0.26, 0.5, 1]];
    for (const [r, z, up, t] of rings)
      for (let i = 0; i < sides; i++) {
        const x = Math.cos((i / sides) * TAU), y = Math.sin((i / sides) * TAU), k = Math.hypot(1, up);
        pos.push(x * r, y * r, z); nor.push(x / k, y / k, up / k); top.push(t);
      }
    pos.push(0, 0, 0); nor.push(0, 0, 1); top.push(1);
    for (let i = 0; i < sides; i++) {
      const a = i, b = (i + 1) % sides;
      idx.push(a, b, b + sides, a, b + sides, a + sides, sides + a, sides + b, 2 * sides);
    }
    const g = new THREE.InstancedBufferGeometry();
    g.setIndex(idx);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('aTop', new THREE.Float32BufferAttribute(top, 1));
    g.instanceCount = cols * rows;
    if (this.pins) this.pins.geometry = g;
    else { this.pins = new THREE.Mesh(g, this.skin); this.pins.frustumCulled = false; this.pinScene.add(this.pins); }

    // Start with every pin sunk, so the opening raises them.
    this.gl.setClearColor(new THREE.Color(0, 0, 0), 1);
    for (const s of this.state) { this.gl.setRenderTarget(s); this.gl.clear(); }
    this.gl.setRenderTarget(null);
  }

  private place(r: Relief) {
    r.root.position.set(this.anchor.x, this.anchor.y, 0);
    r.root.scale.set(this.anchor.z, this.anchor.z, 0.5 + this.anchor.z * 0.3);
  }

  private drawWords() {
    const words = this.scenes[this.current]?.words ?? this.scenes[0]?.words;
    if (!words) return;
    const b = this.sim.uniforms.uBoard!.value as THREE.Vector2, c = this.textCanvas, k = 1400 / b.x;
    c.width = 1400; c.height = Math.round(b.y * k);
    const g = c.getContext('2d')!;
    g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
    const lines = words.split('\n'), use = this.view.tall ? lines : [lines.join('')];
    const font = (s: number) => `800 ${s}px "Sofia Sans Extra Condensed Variable", "Arial Narrow", sans-serif`;
    const solo = this.current > 0;
    g.font = font(100);
    const widest = Math.max(...use.map((l) => g.measureText(l).width));
    const maxW = this.view.w * (solo && !this.view.tall ? 0.42 : this.view.tall ? 0.82 : 0.84) * k;
    const maxH = (this.view.h * (this.view.tall ? 0.5 : solo ? 0.7 : 0.6 - clamp(this.camera.aspect - 1.6, 0, 0.7) * 0.22) * k) / use.length;
    const size = Math.min((maxW / widest) * 100, maxH / 0.74);
    g.font = font(size);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    const cx = c.width / 2 + (solo ? this.anchor.x : 0) * k;
    const cy = c.height / 2 - (this.view.tall ? this.anchor.y * 0.75 : solo ? 0 : this.view.h * (0.1 + clamp(this.camera.aspect - 1.6, 0, 0.7) * 0.07)) * k;
    const step = size * 0.98;
    use.forEach((l, i) => g.fillText(l, cx, cy + size * 0.35 + (i - (use.length - 1) / 2) * step));
    this.text.dispose();
    this.text.needsUpdate = true;
  }

  /** Continuous position along the scenes: 2.5 is halfway between the second and third industry. */
  setProgress(p: number) {
    this.targetP = p;
    const next = Math.round(p);
    if (next !== this.current) this.show(next);
  }

  private show(i: number) {
    const from = this.current, s = this.scenes[i]!;
    this.current = i;
    if (s.words) this.drawWords();
    if (s.shape) {
      if (!this.reliefs.has(s.shape)) {
        const r = RELIEFS[s.shape]();
        this.reliefs.set(s.shape, r); this.hidden.add(r.root); this.place(r);
      }
    }
    for (const [k, r] of this.reliefs) r.root.visible = k === s.shape;
    const u = this.skin.uniforms, set = (t: THREE.Color[], p: Palette) => [p.deep, p.mid, p.tip, p.rim].forEach((c, n) => t[n]!.set(c));
    if (from >= 0) {
      set(u.uA!.value, this.scenes[from]!.palette);
      set(u.uB!.value, s.palette);
      const o = s.words && !i ? new THREE.Vector2() : new THREE.Vector2(this.anchor.x, this.anchor.y);
      this.sim.uniforms.uWaveAt!.value.copy(o);
      this.wave = 0; this.waveMix = 0;
      if (this.opts.still) { this.wave = 999; this.waveMix = 999; }
    } else { set(u.uA!.value, s.palette); set(u.uB!.value, s.palette); }
  }

  /** Sink the pins and play the opening again. */
  replay() { this.opening = this.opts.still ? 1 : 0.1; }

  setMethod(i: number) {
    this.methodOn = i >= 0;
    if (i >= 0) this.sim.uniforms.uMethod!.value = i;
  }

  /** Screen areas, in CSS pixels, where text sits. Pins there are pressed flat. */
  setRects(r: (PressRect | null)[]) {
    const h = this.sim.uniforms.uScreen!.value.y;
    [0, 1].forEach((i) => {
      const q = r[i], v = this.sim.uniforms.uRect!.value[i] as THREE.Vector4;
      if (q && q.w > 0) v.set(q.x + q.w / 2, h - (q.y + q.h / 2), q.w / 2, q.h / 2);
      else v.set(0, 0, 0, 0);
    });
  }

  point(x: number, y: number, on: boolean) {
    Object.assign(this.pointer, { px: x, py: y, on: on ? 1 : 0, nx: (x / innerWidth) * 2 - 1, ny: 1 - (y / this.sim.uniforms.uScreen!.value.y) * 2 });
  }

  start() { if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame(this.loop); } }
  stop() { cancelAnimationFrame(this.raf); this.raf = 0; }

  private loop = (now: number) => {
    this.raf = requestAnimationFrame(this.loop);
    const real = (now - this.last) / 1000;
    this.last = now;
    this.step(Math.min(real, 1 / 30));
    this.draw();
    // If the device can't keep up, trade sharpness for smoothness.
    if (++this.seen > 40 && real < 0.5) {
      this.slow = lerp(this.slow, real, 0.05);
      if (this.seen > 90 && this.slow > 1 / 40) {
        if (this.ratio > 1.05) { this.ratio = Math.max(1, this.ratio * 0.8); this.gl.setPixelRatio(this.ratio); }
        else if (this.budget > 9000) { this.budget = Math.round(this.budget * 0.65); this.resize(); }
        else if (this.ratio > 0.8) { this.ratio = 0.75; this.gl.setPixelRatio(this.ratio); }
        this.seen = 0; this.slow = 0;
      }
    }
  };

  step(dt: number) {
    const { still } = this.opts, u = this.sim.uniforms, s = this.scenes[this.current];
    if (!s) return;
    this.time += dt;
    this.opening = still ? 1 : Math.min(1, this.opening + dt / 2.8);
    // Long jumps skip the scenes in between; the camera filter in moveCamera keeps the move smooth.
    this.p = still ? Math.round(this.targetP) : Math.abs(this.targetP - this.p) > 1.3 ? this.targetP : lerp(this.p, this.targetP, 1 - Math.exp(-dt * 9));
    if (this.wave < 200) this.wave += dt * this.view.w * 0.72;
    if (this.waveMix < 200) this.waveMix += dt * this.view.w * 0.72;
    this.moveCamera(dt);

    // Pointer: cast onto the board and press harder while it moves over it.
    const q = this.pointer;
    q.press = lerp(q.press, q.on, 1 - Math.exp(-dt * 7));
    if (q.on) {
      this.ray.setFromCamera(new THREE.Vector2(q.nx, q.ny), this.camera);
      const hit = this.ray.ray.intersectPlane(this.plane, new THREE.Vector3());
      if (hit) q.press < 0.05 ? this.at.set(hit.x, hit.y) : this.at.lerp(new THREE.Vector2(hit.x, hit.y), 1 - Math.exp(-dt * 16));
    }

    const rise = still ? 1 : ease(clamp((this.opening - 0.18) / 0.5));
    if (s.shape) { reliefTime.value = this.time; this.reliefs.get(s.shape)!.update(this.time, still); }
    // The key light follows whatever is on the board.
    const focus = this.skin.uniforms.uFocus!.value as THREE.Vector3, centred = !!s.words && !this.current;
    focus.lerp(new THREE.Vector3(centred ? 0 : this.anchor.x, centred && !this.view.tall ? this.view.h * 0.08 : this.anchor.y, centred ? this.view.w * 0.56 : this.anchor.z * 8.2), still ? 1 : 1 - Math.exp(-dt * 2.5));
    const g = this.gl;
    g.setRenderTarget(this.height); g.setClearColor(new THREE.Color(0, 0, 0), 1); g.clear();
    if (s.shape) g.render(this.hidden, this.hiddenCam);

    u.uText!.value = s.words ? rise : 0;
    u.uMethodAmt!.value = lerp(u.uMethodAmt!.value, this.methodOn && s.shape ? 1 : 0, 1 - Math.exp(-dt * 5));
    u.uTime!.value = this.time;
    u.uPress!.value = q.press;
    u.uWave!.value = this.wave;
    u.uWaveAmp!.value = still ? 0 : 1.15 * Math.max(0, 1 - this.wave / (this.view.w * 1.1));
    if (!still && this.opening < 1 && this.current === 0) { u.uWaveAt!.value.set(0, -this.view.h * 0.6); u.uWave!.value = this.opening * this.view.h * 2.6; u.uWaveAmp!.value = 1.6 * (1 - this.opening); }
    u.tHeight!.value = this.height.texture;
    (u.uViewProj!.value as THREE.Matrix4).multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    const parts = still ? 12 : 2;
    for (let i = 0; i < parts; i++) {
      u.uDt!.value = still ? 1 / 40 : dt / parts;
      u.tPrev!.value = this.state[0].texture;
      this.pass(this.sim, this.state[1]);
      this.state.reverse();
    }

    const turn = still ? 0.6 : this.time * 0.12 + this.p * 0.55;
    const sx = Math.cos(2.25 + Math.sin(turn) * 0.5), sy = Math.sin(2.25 + Math.sin(turn) * 0.5);
    this.lit.uniforms.uSun!.value.set(sx, sy / 0.866);
    this.lit.uniforms.tState!.value = this.state[0].texture;
    this.pass(this.lit, this.light);
    this.skin.uniforms.uSunDir!.value.set(sx, sy, 0.95).normalize();
    this.skin.uniforms.uRimDir!.value.set(-sx * 1.1, -sy * 0.8, 0.42).normalize();
    this.skin.uniforms.uWaveMix!.value = this.waveMix;
    this.skin.uniforms.tState!.value = this.state[0].texture;
    this.skin.uniforms.tLight!.value = this.light.texture;
  }

  private pass(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget) {
    this.quad.material = m;
    this.gl.setRenderTarget(to);
    this.gl.render(this.quadScene, this.flat);
  }

  private moveCamera(dt: number) {
    const { still } = this.opts, n = POSES.length - 1, i = clamp(Math.floor(this.p), 0, n), f = clamp(this.p - i);
    const a = POSES[i]!, b = POSES[Math.min(n, i + 1)]!, k = ease(f);
    const dive = Math.sin(Math.PI * f) ** 2, open = 1 - ease(this.opening);
    const drift = still ? 0 : 1;
    const yaw = lerp(a.yaw, b.yaw, k) + Math.sin(this.time * 0.23) * 0.045 * drift + this.pointer.nx * 0.05 * drift + dive * (i % 2 ? 0.5 : -0.5) + open * 0.55;
    const pitch = lerp(a.pitch, b.pitch, k) + Math.sin(this.time * 0.31) * 0.02 * drift - this.pointer.ny * 0.03 * drift + dive * 0.62 + open * 0.95;
    const D = (this.view.h / 2 / Math.tan((FOV * Math.PI) / 360)) * lerp(a.far, b.far, k) * (1 - dive * 0.42) * (1 - open * 0.5);
    const tx = dive * this.anchor.x * 0.6, ty = this.view.tall ? dive * this.anchor.y * 0.5 : 0;
    const want = { yaw, pitch, D, tx, ty, roll: dive * (i % 2 ? 0.12 : -0.12), haze: Math.max(dive, open) };
    const c = (this.cam ??= { ...want }), soft = still ? 1 : 1 - Math.exp(-dt * 8);
    for (const key of Object.keys(want) as (keyof typeof want)[]) c[key] = lerp(c[key], want[key], soft);
    this.aim(c);
  }

  private aim({ yaw, pitch, D, tx, ty, roll, haze }: NonNullable<Board['cam']>) {
    this.camera.position.set(tx + D * Math.sin(yaw) * Math.cos(pitch), ty - D * Math.sin(pitch), D * Math.cos(yaw) * Math.cos(pitch) + 0.6);
    this.camera.up.set(Math.sin(roll), 1, 0);
    this.camera.lookAt(tx, ty, 0.6);
    this.camera.updateMatrixWorld();
    const far = this.view.h * 1.744;
    this.skin.uniforms.uFog!.value.set(far * lerp(1.1, 0.62, haze), far * lerp(1.45, 1.12, haze));
  }

  /** Only draw the block of pins the camera can see. */
  private cull() {
    const s = this.sim.uniforms, grid = s.uGrid!.value as THREE.Vector2, b = s.uBoard!.value as THREE.Vector2;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    const o = this.camera.position, d = new THREE.Vector3();
    for (const [cx, cy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
      d.set(cx, cy, 0.5).unproject(this.camera).sub(o);
      for (const z of [-1.2, 5]) {
        // Rays that miss the board run off toward the horizon: follow them to its edge.
        const k = d.z < -1e-3 && o.z > z ? (z - o.z) / d.z : 1e4;
        const x = o.x + d.x * k, y = o.y + d.y * k;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
    }
    const cell = (v: number, size: number, n: number, pad: number) => Math.round(clamp(Math.floor(((v / size) + 0.5) * n) + pad, 0, n));
    const c0 = cell(x0, b.x, grid.x, -3), c1 = cell(x1, b.x, grid.x, 4), r0 = cell(y0, b.y, grid.y, -3), r1 = cell(y1, b.y, grid.y, 4);
    this.skin.uniforms.uWindow!.value.set(c0, r0, Math.max(1, c1 - c0));
    (this.pins!.geometry as THREE.InstancedBufferGeometry).instanceCount = Math.max(1, (c1 - c0) * (r1 - r0));
  }

  draw() {
    const g = this.gl, s = this.scenes[this.current];
    if (!s) return;
    this.cull();
    g.setRenderTarget(null);
    // Behind the board, change colour as the wave reaches the far edge, so the horizon never shows a seam.
    const u = this.skin.uniforms, far = this.view.w * 0.5 + this.view.h * 0.6;
    g.setClearColor((u.uA!.value[0] as THREE.Color).clone().lerp(u.uB!.value[0], ease(clamp(this.waveMix / far - 0.35))), 1);
    g.clear();
    g.render(this.pinScene, this.camera);
  }
}
