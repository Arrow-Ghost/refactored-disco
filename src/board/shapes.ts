import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Shape } from '../lib/catalogue';
import { heightFrag, heightVert } from './shaders';

/** An object that lives behind the board. Drawn inside a box of about 8 by 8; z is how far it sticks out. */
export interface Relief {
  root: THREE.Group;
  update(t: number, still: boolean): void;
}

const time = { value: 0 };
export const reliefTime = time;

const surface = (curl = 0) =>
  new THREE.ShaderMaterial({
    vertexShader: heightVert,
    fragmentShader: heightFrag,
    side: THREE.DoubleSide,
    uniforms: { uCurl: { value: curl }, uTime: time },
  });
const plain = surface();

type P3 = [number, number, number];
const mesh = (g: THREE.BufferGeometry, at: P3 = [0, 0, 0], m: THREE.Material = plain) => {
  const o = new THREE.Mesh(g, m);
  o.position.set(...at);
  o.frustumCulled = false;
  return o;
};
const block = (w: number, h: number, d: number, r = 0.15, at: P3 = [0, 0, 0], m?: THREE.Material) =>
  mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2)), at, m);
const ball = (r: number, at: P3, s: P3 = [1, 1, 1]) => {
  const o = mesh(new THREE.SphereGeometry(r, 32, 24), at);
  o.scale.set(...s);
  return o;
};
const disc = (r: number, d: number, at: P3) => {
  const o = mesh(new THREE.CylinderGeometry(r, r, d, 48), at);
  o.rotation.x = Math.PI / 2;
  return o;
};
const extrude = (s: THREE.Shape, depth: number, at: P3 = [0, 0, 0], bevel = 0.12) =>
  mesh(new THREE.ExtrudeGeometry(s, { depth, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 24 }), at);
const polygon = (pts: [number, number][]) => new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
const roundRect = (w: number, h: number, r: number) => {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y).lineTo(x + w - r, y).quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r).quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h).quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r).quadraticCurveTo(x, y, x + r, y);
  return s;
};
const group = (...o: THREE.Object3D[]) => new THREE.Group().add(...o);
const wave = (t: number, speed: number, phase = 0) => Math.sin(t * speed + phase);

function phone(): Relief {
  const frame = roundRect(4.1, 7.8, 0.75);
  frame.holes.push(roundRect(3.5, 6.8, 0.4));
  const icons = Array.from({ length: 12 }, (_, i) =>
    block(0.82, 0.82, 1.2, 0.2, [((i % 3) - 1) * 1.08, 2.35 - Math.floor(i / 3) * 1.12, 0.6]));
  const heart = new THREE.Shape();
  heart.moveTo(0, -1.1).bezierCurveTo(-2.1, 0.3, -1.1, 1.7, 0, 0.7).bezierCurveTo(1.1, 1.7, 2.1, 0.3, 0, -1.1);
  const like = extrude(heart, 0.9, [2.15, 2.35, 1.2], 0.16);
  const bubble = group(block(2.7, 1.5, 1.5, 0.6), extrude(polygon([[-0.9, -0.4], [0.1, -0.4], [-1, -1.35]]), 0.5, [0, 0, 0]));
  bubble.position.set(-2.35, -1.9, 1.6);
  const body = group(extrude(frame, 1.25), block(3.6, 6.9, 0.9, 0.2, [0, 0, 0]), block(2.9, 0.75, 1.9, 0.35, [0, -2.75, 0.2]), ...icons, like, bubble);
  const root = group(body);
  return {
    root,
    update(t, still) {
      const s = still ? 0 : t;
      body.rotation.set(wave(s, 0.5) * 0.12, wave(s, 0.62) * 0.3, -0.16);
      icons.forEach((o, i) => (o.position.z = 0.55 + Math.max(0, wave(s, 1.8, -i * 0.5)) * 0.65));
      like.scale.setScalar(0.82 + Math.max(0, wave(s, 2.6)) * 0.16);
      bubble.position.y = -1.9 + wave(s, 1.1) * 0.22;
    },
  };
}

function temple(): Relief {
  const columns = Array.from({ length: 6 }, (_, i) => {
    const x = (i - 2.5) * 1.18;
    return group(mesh(new THREE.CylinderGeometry(0.34, 0.41, 3.7, 24), [x, -0.35, 1.2]), block(0.98, 0.3, 1.5, 0.06, [x, 1.6, 1]), block(0.98, 0.3, 1.5, 0.06, [x, -2.25, 1]));
  });
  const roof = polygon([[-4, 0], [4, 0], [0, 1.75]]);
  roof.holes.push(polygon([[-2.7, 0.3], [2.7, 0.3], [0, 1.35]]));
  const body = group(
    ...columns,
    block(7.6, 0.7, 2.6, 0.08, [0, 2.05, 0.6]), extrude(roof, 1.9, [0, 2.45, 0]), extrude(polygon([[-3, 0.2], [3, 0.2], [0, 1.5]]), 0.8, [0, 2.45, 0]),
    block(7.3, 0.5, 3, 0.05, [0, -2.65, 0.5]), block(8, 0.5, 3.8, 0.05, [0, -3.15, 0.5]), block(8.7, 0.5, 4.6, 0.05, [0, -3.65, 0.5]),
  );
  return { root: group(body), update: (t, still) => { const s = still ? 0 : t; body.rotation.set(0.05, wave(s, 0.45) * 0.34, 0); } };
}

function people(): Relief {
  const person = () => {
    const head = group(ball(1.32, [0, 0, 0], [0.88, 1.08, 0.95]), ball(0.26, [0, -0.1, 1.24]), ball(0.17, [-0.42, 0.22, 1.12]), ball(0.17, [0.42, 0.22, 1.12]));
    head.position.set(0, 1.55, 0.85);
    const p = group(head, mesh(new THREE.CylinderGeometry(0.5, 0.62, 1.3, 24), [0, 0.2, 0.6]), ball(2.1, [0, -1.95, 0.35], [1.12, 0.92, 0.75]), block(4.4, 2.4, 2.4, 1, [0, -3.05, 0.3]));
    return { p, head };
  };
  const a = person(), b = person();
  a.p.position.set(-1.35, -0.35, 0.55);
  b.p.position.set(2.1, 0.75, -0.55); b.p.scale.setScalar(0.88);
  const root = group(a.p, b.p);
  return {
    root,
    update(t, still) {
      const s = still ? 0.6 : t;
      a.head.rotation.set(wave(s, 1.5) * 0.14, 0.35 + wave(s, 0.7) * 0.4, 0);
      b.head.rotation.set(Math.max(0, wave(s, 2.2)) * 0.25, -0.5 + wave(s, 0.6, 1) * 0.35, 0);
      a.p.rotation.y = wave(s, 0.4) * 0.15;
    },
  };
}

function briefcase(): Relief {
  const handle = mesh(new THREE.TorusGeometry(1.45, 0.36, 16, 40, Math.PI), [0, 2.15, 0.9]);
  handle.scale.y = 0.95;
  const lid = group(block(7.9, 2.3, 3.5, 0.45, [0, 1.1, 0.1]), handle);
  const body = group(lid, block(7.9, 3.6, 2.4, 0.45, [0, -1.8, 0.1]), block(1.4, 1.3, 5, 0.15, [0, 0, 0.1]), block(0.7, 1.7, 4.6, 0.1, [-2.6, 0, 0.1]), block(0.7, 1.7, 4.6, 0.1, [2.6, 0, 0.1]));
  return {
    root: group(body),
    update(t, still) {
      const s = still ? 0 : t;
      body.rotation.set(0.04, wave(s, 0.5) * 0.32, wave(s, 0.35) * 0.05);
      const open = Math.max(0, wave(s, 0.6)) ** 2;
      lid.position.y = open * 0.45;
    },
  };
}

function newspaper(): Relief {
  const m = surface(0.8);
  const slab = (w: number, h: number, d: number, at: P3) => {
    const g = new THREE.BoxGeometry(w, h, d, Math.ceil(w * 6), Math.ceil(h * 6), 1);
    return mesh(g, at, m);
  };
  const lines: THREE.Mesh[] = [];
  const line = (x: number, y: number, w: number) => {
    const o = slab(w, 0.27, 0.95, [x + w / 2, y, 1.05]);
    o.geometry.translate(w / 2, 0, 0); o.position.x = x; lines.push(o); return o;
  };
  const body = group(
    slab(7.2, 8.4, 0.5, [0, 0, 0.75]),
    slab(6.2, 0.95, 1.5, [0, 3.25, 1.05]),
    slab(3, 2.5, 1.2, [-1.6, 0.9, 1.05]),
    ...[1.95, 1.4, 0.85, 0.3, -0.25].map((y, i) => line(0.35, y, [2.75, 2.5, 2.75, 2.2, 2.6][i]!)),
    ...[-1.15, -1.7, -2.25, -2.8, -3.35].map((y, i) => line(-3.1, y, [2.9, 2.6, 2.9, 2.75, 1.7][i]!)),
    ...[-1.15, -1.7, -2.25, -2.8, -3.35].map((y, i) => line(0.35, y, [2.5, 2.75, 2.3, 2.75, 2][i]!)),
  );
  return {
    root: group(body),
    update(t, still) {
      const s = still ? 0 : t;
      body.rotation.set(0, wave(s, 0.5) * 0.16, 0.12);
      const c = still ? 9 : (s * 2.1) % 24;
      lines.forEach((o, i) => (o.scale.x = Math.max(0.02, Math.min(1, c - i * 0.8))));
    },
  };
}

function heartbeat(): Relief {
  const cross = group(block(2.7, 7.4, 2.6, 0.5, [0, 0, 0.1]), block(7.4, 2.7, 2.6, 0.5, [0, 0, 0.1]));
  const N = 620;
  const trace = new THREE.InstancedMesh(new THREE.SphereGeometry(0.25, 10, 8), plain, N);
  trace.frustumCulled = false;
  const at = new THREE.Matrix4();
  const beat = (x: number) => {
    const p = ((x % 6.2) + 6.2) % 6.2 - 3.1;
    const g = (c: number, w: number, a: number) => a * Math.exp(-(((p - c) / w) ** 2));
    return g(-1, 0.28, 0.35) + g(-0.28, 0.1, -0.5) + g(0, 0.13, 3.1) + g(0.3, 0.12, -1.1) + g(1.25, 0.36, 0.6);
  };
  // Even steps along the curve, so the steep spikes stay solid.
  const xs: number[] = [];
  let run = 0;
  const fine = 6000, len: number[] = [];
  for (let i = 0; i < fine; i++) { const x = (i / fine) * 34 - 17, d = 34 / fine; run += Math.hypot(d, beat(x + d) - beat(x)); len.push(run); }
  for (let i = 0, j = 0; i < N; i++) { while (j < fine - 1 && len[j]! < (i / N) * run) j++; xs.push((j / fine) * 34 - 17); }
  return {
    root: group(cross, trace),
    update(t, still) {
      const s = still ? 0.4 : t;
      const thump = Math.exp(-(((s * 1.1) % 1) * 5)) * 0.16;
      cross.scale.set(0.8 + thump, 0.8 + thump, 0.75 + thump * 3);
      const head = still ? 99 : ((s * 9) % 40) - 18;
      for (let i = 0; i < N; i++) {
        const x = xs[i]!, behind = head - x;
        const live = behind < 0 ? 0.55 : Math.max(0.55, Math.exp(-behind * 0.09));
        at.makeTranslation(x, beat(x) * 1.05, 3.3 * live);
        trace.setMatrixAt(i, at);
      }
      trace.instanceMatrix.needsUpdate = true;
    },
  };
}

function plane(): Relief {
  const hull = mesh(new THREE.CapsuleGeometry(0.72, 6.2, 12, 32), [0, 0.1, 0.9]);
  const side = (f: number) => group(
    extrude(polygon([[0, 1.2], [f * 4.5, -0.9], [f * 4.5, -1.55], [0, -0.75]]), 0.3, [0, 0, 0.55]),
    extrude(polygon([[0, -2.5], [f * 1.75, -3.25], [f * 1.75, -3.65], [0, -3.4]]), 0.22, [0, 0, 0.75]),
    mesh(new THREE.CapsuleGeometry(0.34, 0.75, 8, 20), [f * 1.95, 0.45, 0.75]),
  );
  const fin = block(0.24, 1.5, 1.7, 0.08, [0, -2.9, 1.7]);
  const craft = group(hull, side(1), side(-1), fin);
  const clouds = Array.from({ length: 7 }, (_, i) => {
    const c = group(ball(1.15, [0, 0, 0], [1.4, 0.8, 0.45]), ball(0.85, [1.2, 0.35, 0], [1, 0.9, 0.5]), ball(0.8, [-1.2, -0.1, 0], [1.1, 0.8, 0.45]));
    c.position.set(((i * 5.3) % 15) - 7, 0, 0.12);
    return c;
  });
  const lane = group(...clouds);
  const heading = group(craft, lane);
  heading.rotation.z = -0.62;
  craft.scale.setScalar(1.08);
  return {
    root: group(heading),
    update(t, still) {
      const s = still ? 0 : t;
      craft.rotation.set(wave(s, 0.5) * 0.1, wave(s, 0.8) * 0.42, wave(s, 0.8, 0.5) * -0.08);
      craft.position.z = 0.85 + wave(s, 0.6) * 0.15;
      clouds.forEach((c, i) => (c.position.y = 10 - ((s * 2.2 + i * 3.1) % 20)));
    },
  };
}

function car(): Relief {
  const lower = new THREE.Shape();
  lower.moveTo(-4.3, -1.15).lineTo(4.25, -1.15).quadraticCurveTo(4.5, -0.2, 4.1, 0.25).lineTo(2.5, 0.6).lineTo(-3.2, 0.68).quadraticCurveTo(-4.5, 0.4, -4.3, -1.15);
  const top = polygon([[-2.9, 0.5], [2.55, 0.5], [1.05, 2.25], [-1.75, 2.25]]);
  top.holes.push(polygon([[-2.1, 0.75], [-0.35, 0.75], [-0.35, 1.9], [-1.5, 1.9]]), polygon([[0, 0.75], [1.85, 0.75], [0.88, 1.9], [0, 1.9]]));
  const wheel = (x: number) => {
    const spokes = Array.from({ length: 5 }, (_, i) => {
      const o = block(0.2, 0.68, 0.6, 0.05); o.rotation.z = (i / 5) * Math.PI * 2;
      o.position.set(-Math.sin(o.rotation.z) * 0.34, Math.cos(o.rotation.z) * 0.34, 0.1); return o;
    });
    const w = group(mesh(new THREE.TorusGeometry(0.82, 0.24, 14, 36)), ...spokes, ball(0.2, [0, 0, 0.3]));
    w.position.set(x, -1.25, 2.15); return w;
  };
  const wheels = [wheel(-2.55), wheel(2.45)];
  const body = group(extrude(lower, 1.7), extrude(top, 1.3), extrude(polygon([[-2.7, 0.5], [2.3, 0.5], [1, 2.1], [-1.7, 2.1]]), 0.5), block(0.55, 0.32, 0.5, 0.1, [4, -0.1, 1.9]), block(0.35, 0.42, 0.5, 0.1, [-4.1, 0, 1.9]), block(0.6, 0.14, 0.4, 0.05, [-0.1, 0.25, 1.95]));
  const dashes = Array.from({ length: 9 }, () => block(1.7, 0.34, 1.1, 0.1, [0, -3.3, 0]));
  const edge = block(40, 0.3, 0.9, 0.1, [0, -2.35, 0]);
  const rings = Array.from({ length: 3 }, () => mesh(new THREE.TorusGeometry(1, 0.075, 10, 40, 1.1), [4.2, 0, 0.7]));
  rings.forEach((r) => (r.rotation.z = -0.55));
  const root = group(body, ...wheels, ...dashes, edge, ...rings);
  return {
    root,
    update(t, still) {
      const s = still ? 0 : t;
      body.position.y = Math.abs(wave(s, 7)) * 0.05;
      body.rotation.y = wave(s, 0.5) * 0.12;
      wheels.forEach((w) => (w.rotation.z = -s * 5));
      dashes.forEach((d, i) => (d.position.x = 16 - ((s * 6 + i * 3.6) % 32.4)));
      rings.forEach((r, i) => {
        const k = still ? (i + 1) / 3 : (s * 0.6 + i / 3) % 1;
        r.scale.set(0.6 + k * 3, 0.6 + k * 3, 1 - k * 0.6);
      });
    },
  };
}

function coins(): Relief {
  const coin = (r: number) => {
    const arc = mesh(new THREE.TorusGeometry(r * 0.42, r * 0.125, 14, 40, Math.PI * 1.36), [r * 0.1, 0, 0]);
    arc.rotation.z = Math.PI * 0.32; arc.scale.z = 2.6;
    const mark = () => group(arc.clone(), block(r * 0.66, r * 0.11, r * 0.6, 0.02, [-r * 0.24, r * 0.14, 0]), block(r * 0.66, r * 0.11, r * 0.6, 0.02, [-r * 0.24, -r * 0.14, 0]));
    const front = mark(), back = mark();
    front.position.z = r * 0.14; back.position.z = -r * 0.14; back.rotation.y = Math.PI;
    const edge = (z: number) => mesh(new THREE.TorusGeometry(r * 0.9, r * 0.1, 14, 56), [0, 0, z]);
    return group(disc(r * 0.95, r * 0.1, [0, 0, 0]), edge(r * 0.09), edge(-r * 0.09), front, back);
  };
  const big = coin(3), small = coin(1.45);
  const stack = Array.from({ length: 6 }, (_, i) => mesh(new THREE.CylinderGeometry(1.25, 1.25, 0.4, 40), [2.9 + Math.sin(i * 2.3) * 0.1, -3.5 + i * 0.52, 0.5]));
  big.position.set(-0.9, 0.55, 0.9); small.position.set(2.9, 1.5, 1);
  return {
    root: group(big, small, ...stack),
    update(t, still) {
      const s = still ? 0.25 : t;
      const turn = (s * 0.42) % 1, spin = turn < 0.45 ? 0 : ((turn - 0.45) / 0.55) ** 2 * (3 - 2 * ((turn - 0.45) / 0.55));
      big.rotation.set(0.08, 0.2 + spin * Math.PI * 2 + wave(s, 1) * 0.08, 0);
      small.position.y = 1.35 + Math.abs(wave(s, 2.1)) * 1.4;
      small.rotation.set(0.1, s * 1.05, 0);
      stack.forEach((c, i) => (c.position.y = -3.5 + i * 0.52));
    },
  };
}

function bag(): Relief {
  const make = () => {
    const grip = (z: number, x: number) => { const o = mesh(new THREE.TorusGeometry(1.15, 0.2, 14, 40, Math.PI), [x, 2.05, z]); o.scale.y = 1.25; return o; };
    const front = polygon([[-2.6, 2.1], [2.6, 2.1], [3, -3.4], [-3, -3.4]]);
    const b = group(extrude(front, 1.5, [0, 0, 0], 0.18), grip(1.7, 0), grip(0.5, 0.35), block(5.2, 0.28, 2, 0.1, [0, 1.65, 1]), ball(0.26, [-1.15, 1.65, 2]), ball(0.26, [1.15, 1.65, 2]));
    const tag = extrude(polygon(Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 0.62 : 1.4, a = (i / 10) * Math.PI * 2 + Math.PI / 2; return [Math.cos(a) * r, Math.sin(a) * r] as [number, number]; })), 1, [0, -0.95, 1.6], 0.14);
    b.add(tag);
    const pivot = group(b); b.position.y = -2.6; pivot.position.y = 2.6; return pivot;
  };
  const a = make(), b = make();
  const large = group(a), little = group(b);
  large.position.set(-1.05, 0.25, 0.35); large.scale.setScalar(0.98);
  little.position.set(2.6, -1.45, -0.2); little.scale.setScalar(0.62);
  return {
    root: group(large, little),
    update(t, still) {
      const s = still ? 0 : t;
      a.rotation.set(0, wave(s, 0.7) * 0.35, wave(s, 1.2) * 0.09);
      b.rotation.set(0, wave(s, 0.8, 1) * 0.4, wave(s, 1.5, 1.4) * 0.14);
    },
  };
}

export const RELIEFS: Record<Shape, () => Relief> = { phone, temple, people, briefcase, newspaper, heartbeat, plane, car, coins, bag };
