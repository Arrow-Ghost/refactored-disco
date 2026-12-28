/** Shared by the simulation and the pins: where a pin sits on the board. Rows are offset like a honeycomb. */
const pinPosition = /* glsl */ `
uniform vec2 uGrid;
uniform float uPitch;
vec2 pinPosition(vec2 cell) {
  float shift = mod(cell.y, 2.0) * 0.5 - 0.25;
  return vec2((cell.x + 0.5 + shift - uGrid.x * 0.5) * uPitch,
              (cell.y + 0.5 - uGrid.y * 0.5) * uPitch * 0.866);
}
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
`;

/** Hidden scene: writes how far each surface sticks out of the board. */
export const heightVert = /* glsl */ `
uniform float uCurl;
uniform float uTime;
varying float vHeight;
void main() {
  vec4 local = vec4(position, 1.0);
  #ifdef USE_INSTANCING
    local = instanceMatrix * local;
  #endif
  vec4 world = modelMatrix * local;
  world.z += uCurl * (sin(world.x * 0.9 + uTime * 1.3) * 0.5 + sin(world.y * 0.7 - uTime) * 0.25);
  vHeight = world.z;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;
export const heightFrag = /* glsl */ `
varying float vHeight;
void main() { gl_FragColor = vec4(max(vHeight, 0.0), 0.0, 0.0, 1.0); }
`;

export const screenVert = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

/** One spring per pin. R height, G velocity, B accent, A pressed. */
export const simFrag = /* glsl */ `
precision highp float;
${pinPosition}
uniform sampler2D tPrev, tHeight, tText, tVideo;
uniform vec2 uBoard, uPointer, uWaveAt;
uniform vec3 uObject, uVideoFit;
uniform vec4 uRect[2];
uniform mat4 uViewProj;
uniform vec2 uScreen;
uniform float uTime, uDt, uPress, uText, uVideo, uMethodAmt, uWave, uWaveAmp, uCalm;
uniform int uMethod;

float box(vec2 p, vec2 c, vec2 b) { vec2 d = abs(p - c) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
float bump(vec2 p, vec2 c, float r) { float d = length(p - c) / r; return exp(-d * d * 2.0); }
float noise(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(hash(vec2(i, 7.0)), hash(vec2(i + 1.0, 7.0)), f); }

/** What each AI method looks like in pins. x: height, y: accent, z: how much of the object stays. */
vec3 method(vec2 q, float base) {
  float t = uTime;
  if (uMethod == 0) {
    float y = 4.6 - mod(t * 2.4, 10.4);
    float line = exp(-pow((q.y - y) * 2.6, 2.0));
    float seen = smoothstep(0.0, 0.4, q.y - y);
    return vec3(line * 1.5 * step(abs(q.x), 4.8), line * step(abs(q.x), 4.8), mix(0.55, 1.0, seen));
  }
  if (uMethod == 1) {
    vec2 c = vec2(sin(t * 0.7), cos(t * 0.9)) * 0.12;
    vec2 b = vec2(3.95, 3.75) + sin(t * 1.7) * 0.08;
    float frame = 1.0 - smoothstep(0.12, 0.24, abs(box(q, c, b)));
    vec2 corner = step(b - 1.5, abs(q - c));
    float f = frame * max(corner.x * corner.y, 0.28);
    return vec3(f * 2.4, f, 1.0);
  }
  if (uMethod == 2) {
    float row = floor((q.y + 4.0) / 1.15);
    float in_ = step(0.0, row) * step(row, 6.0);
    float len = mix(2.2, 4.4, hash(vec2(row, 3.0)));
    float across = smoothstep(-4.4, -4.2, q.x) * (1.0 - smoothstep(len - 0.2, len, q.x));
    float mid = abs(fract((q.y + 4.0) / 1.15) - 0.5) * 2.0;
    float talk = noise(q.x * 2.6 - t * 3.2 + row * 17.0);
    float ridge = (1.0 - smoothstep(0.35, 0.62, mid)) * in_ * across;
    float h = ridge * (0.35 + talk * talk * 2.3);
    return vec3(h, ridge * talk, 0.0);
  }
  if (uMethod == 3) {
    float past = (noise(q.x * 1.3 + 20.0) - 0.5) * 2.0 + q.x * 0.5 - 0.3;
    float ahead = smoothstep(0.6, 4.4, q.x);
    float centre = mix(past, 0.0 + q.x * 0.72 - 0.4, ahead);
    float spread = 0.22 + ahead * 1.7;
    float d = abs(q.y - centre) / spread;
    float on = step(abs(q.x), 4.6);
    float h = exp(-d * d * 1.4) * mix(2.4, 1.3 + 0.5 * sin(t * 2.0 - q.x * 3.0), ahead);
    float bars = step(q.y, centre) * step(-4.2, q.y) * 0.4;
    return vec3(max(h, bars) * on, exp(-d * d * 1.4) * ahead * on, 0.0);
  }
  if (uMethod == 4) {
    float h = 0.0, a = 0.0;
    for (int i = 0; i < 13; i++) {
      float k = float(i);
      vec2 c = vec2(mod(hash(vec2(k, 1.0)) * 10.0 + t * (0.5 + hash(vec2(k, 2.0)) * 0.4), 10.0) - 5.0,
                    (hash(vec2(k, 4.0)) - 0.5) * 8.0 + sin(t + k) * 0.25);
      h = max(h, bump(q, c, 0.62) * 1.35);
    }
    vec2 odd = vec2(sin(t * 1.9) * 2.4 + sin(t * 0.7), cos(t * 1.4) * 2.2);
    float o = bump(q, odd, 0.85);
    float ring = exp(-pow((length(q - odd) - 1.35) * 5.0, 2.0));
    return vec3(max(max(h, o * 2.8), ring * 0.9), max(o, ring), 0.0);
  }
  if (uMethod == 5) {
    vec2 p = q; p.x -= sin(t * 0.8) * 0.25;
    float oval = length(p / vec2(2.9, 3.9));
    float h = (1.0 - smoothstep(0.75, 1.05, oval)) * 0.7;
    float a = 0.0;
    float blink = step(0.06, fract(t * 0.35));
    for (int i = 0; i < 6; i++) {
      float an = float(i) * 1.047;
      vec2 e = vec2(cos(an) * 0.62, sin(an) * 0.3 * blink);
      a = max(a, bump(p, vec2(-1.2, 0.8) + e, 0.24)); a = max(a, bump(p, vec2(1.2, 0.8) + e, 0.24));
    }
    for (int i = 0; i < 4; i++) a = max(a, bump(p, vec2(0.0, 0.9 - float(i) * 0.5), 0.24));
    for (int i = 0; i < 7; i++) {
      float x = (float(i) - 3.0) / 3.0;
      a = max(a, bump(p, vec2(x * 1.25, -2.05 + x * x * (0.35 + 0.2 * sin(t))), 0.24));
    }
    for (int i = 0; i < 15; i++) {
      float an = 3.4 + float(i) / 14.0 * 2.62;
      a = max(a, bump(p, vec2(cos(an) * 2.85, sin(an) * 3.85 + 0.2), 0.24));
    }
    return vec3(max(h, a * 2.4), a, 0.0);
  }
  float h = 0.0, a = 0.0;
  for (int l = 0; l < 4; l++) {
    float n = l == 0 ? 3.0 : l == 3 ? 2.0 : 5.0;
    float x = (float(l) - 1.5) * 2.5;
    float phase = fract(t * 0.45 - float(l) * 0.18);
    float lit = exp(-pow((phase - 0.2) * 7.0, 2.0));
    for (int i = 0; i < 5; i++) {
      if (float(i) >= n) break;
      float b = bump(q, vec2(x, (float(i) - (n - 1.0) * 0.5) * 1.6), 0.56);
      float fire = lit * step(0.35, hash(vec2(float(i) + float(l) * 9.0, floor(t * 0.45 - float(l) * 0.18))));
      h = max(h, b * (0.95 + fire * 1.9)); a = max(a, b * fire);
    }
  }
  float beam = mod(t * 0.45, 1.0) * 12.0 - 5.5;
  h = max(h, exp(-pow((q.x - beam) * 2.2, 2.0)) * step(abs(q.y), 3.7) * step(abs(q.x), 4.2) * 0.45);
  return vec3(h, a, 0.0);
}

float textAt(vec2 uv) {
  vec2 e = 0.75 / uGrid; float s = texture2D(tText, uv).r * 2.0;
  s += texture2D(tText, uv + vec2(e.x, 0.0)).r + texture2D(tText, uv - vec2(e.x, 0.0)).r;
  s += texture2D(tText, uv + vec2(0.0, e.y)).r + texture2D(tText, uv - vec2(0.0, e.y)).r;
  return s / 6.0;
}

void main() {
  vec2 cell = floor(gl_FragCoord.xy);
  vec2 p = pinPosition(cell);
  vec2 uv = p / uBoard + 0.5;
  float rnd = hash(cell + 3.0);
  vec4 prev = texture2D(tPrev, (cell + 0.5) / uGrid);

  float obj = texture2D(tHeight, uv).r;
  float swell = (sin(p.x * 0.55 + uTime * 0.5) + sin(p.y * 0.7 - uTime * 0.37 + p.x * 0.2)) * 0.09 * uCalm;
  float h = max(obj, textAt(uv) * uText * 1.75);
  float accent = 0.0;

  if (uMethodAmt > 0.001) {
    vec2 q = (p - uObject.xy) / uObject.z;
    vec3 m = method(q, h);
    h = mix(h, max(h * m.z, m.x * uObject.z), uMethodAmt);
    accent = m.y * uMethodAmt;
  }
  if (uVideo > 0.001) {
    vec2 vv = (p - uObject.xy) / uVideoFit.xy + 0.5;
    vec2 mv = vec2(1.0 - vv.x, vv.y);
    vec2 e = vec2(0.006, 0.008);
    vec3 c = texture2D(tVideo, mv).rgb * 2.0 + texture2D(tVideo, mv + e).rgb + texture2D(tVideo, mv - e).rgb
           + texture2D(tVideo, mv + vec2(e.x, -e.y)).rgb + texture2D(tVideo, mv + vec2(-e.x, e.y)).rgb;
    float l = dot(c / 6.0, vec3(0.3, 0.59, 0.11));
    vec2 edge = smoothstep(vec2(0.0), vec2(0.07), vv) * smoothstep(vec2(0.0), vec2(0.07), 1.0 - vv);
    h = mix(h, smoothstep(0.08, 0.9, l) * 3.0 * edge.x * edge.y, uVideo);
  }

  h += swell + (rnd - 0.5) * 0.045;
  float ringD = length(p - uWaveAt) - uWave;
  h += exp(-ringD * ringD * 0.8) * uWaveAmp;

  float d = length(p - uPointer);
  h -= uPress * exp(-d * d * 0.9) * (0.9 + max(h, 0.0) * 0.8);
  h += uPress * exp(-pow((d - 1.9) * 1.7, 2.0)) * 0.34;

  vec4 clip = uViewProj * vec4(p, 0.0, 1.0);
  float pressed = 0.0;
  if (clip.w > 0.0) {
    vec2 px = (clip.xy / clip.w * 0.5 + 0.5) * uScreen;
    for (int i = 0; i < 2; i++) {
      if (uRect[i].z <= 0.0) continue;
      pressed = max(pressed, 1.0 - smoothstep(0.0, 84.0, box(px, uRect[i].xy, uRect[i].zw - 24.0) - 24.0));
    }
  }
  h = mix(h, -0.55 + swell * 0.3, pressed);

  float k = mix(55.0, 150.0, rnd);
  float v = prev.g + ((h - prev.r) * k - prev.g * sqrt(k) * 1.15) * uDt;
  float nh = prev.r + v * uDt;
  float ease = 1.0 - exp(-uDt * 9.0);
  gl_FragColor = vec4(nh, v, mix(prev.b, accent, ease), mix(prev.a, pressed, ease));
}
`;

/** Shadow, crowding and neighbour height, worked out once per pin from the height field. */
export const lightFrag = /* glsl */ `
precision highp float;
uniform sampler2D tState;
uniform vec2 uGrid;
uniform vec2 uSun;
uniform float uPitch;
void main() {
  vec2 uv = gl_FragCoord.xy / uGrid;
  float h = texture2D(tState, uv).r;
  float block = 0.0;
  for (int i = 1; i <= 14; i++) {
    float s = float(i) * 1.35;
    float hh = texture2D(tState, uv + uSun * s / uGrid).r;
    block = max(block, (hh - h - s * uPitch * 0.62) / (0.12 + s * uPitch * 0.16));
  }
  float mean = 0.0, crowd = 0.0;
  for (int i = 0; i < 12; i++) {
    float a = float(i) * 0.5236;
    float r = i % 2 == 0 ? 1.0 : 3.2;
    float hh = texture2D(tState, uv + vec2(cos(a), sin(a)) * r / uGrid).r;
    crowd += clamp((hh - h) * 0.9, 0.0, 1.0);
    if (i % 2 == 0) mean += hh / 6.0;
  }
  gl_FragColor = vec4(1.0 - clamp(block, 0.0, 1.0), 1.0 - crowd / 12.0, mean, 1.0);
}
`;

export const pinVert = /* glsl */ `
precision highp float;
${pinPosition}
uniform sampler2D tState, tLight;
uniform vec2 uWaveAt;
uniform vec3 uWindow;
uniform float uWaveMix;
attribute float aTop;
varying vec3 vWorld, vNormal2;
varying vec4 vState;
varying vec3 vLight;
varying float vMix, vRnd;
void main() {
  float id = float(gl_InstanceID);
  vec2 cell = uWindow.xy + vec2(mod(id, uWindow.z), floor(id / uWindow.z));
  vec2 uv = (cell + 0.5) / uGrid;
  vState = texture2D(tState, uv);
  vLight = texture2D(tLight, uv).rgb;
  vec2 p = pinPosition(cell);
  vRnd = hash(cell + 3.0);
  float z = mix(-1.2, vState.r + position.z * uPitch, aTop);
  vWorld = vec3(p + position.xy * uPitch * 0.47, z);
  vNormal2 = normal;
  vMix = smoothstep(0.0, 1.6, uWaveMix - length(p - uWaveAt) - vRnd * 1.4);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}
`;

export const pinFrag = /* glsl */ `
precision highp float;
uniform vec3 uA[4], uB[4];
uniform vec3 uSunDir, uRimDir, uFocus;
uniform vec2 uFog;
varying vec3 vWorld, vNormal2;
varying vec4 vState;
varying vec3 vLight;
varying float vMix, vRnd;

float ggx(vec3 n, vec3 v, vec3 l, float a) {
  vec3 hv = normalize(v + l);
  float nh = max(dot(n, hv), 0.0), a2 = a * a, d = nh * nh * (a2 - 1.0) + 1.0;
  return a2 / (3.1416 * d * d);
}
void main() {
  vec3 deep = mix(uA[0], uB[0], vMix), mid = mix(uA[1], uB[1], vMix);
  vec3 tip = mix(uA[2], uB[2], vMix), rim = mix(uA[3], uB[3], vMix);
  vec3 n = normalize(vNormal2), v = normalize(cameraPosition - vWorld);
  float h = vState.r, pressed = vState.a;

  vec3 base = mix(deep * 1.15, mid, smoothstep(-0.55, 0.35, h));
  base = mix(base, tip, smoothstep(0.45, 2.5, h) * 0.9);
  base = mix(base, rim, clamp(vState.b, 0.0, 1.0) * 0.85);
  base *= 0.9 + vRnd * 0.2;

  float buried = clamp(1.0 + (vWorld.z - min(vLight.b, h)) * 1.7, 0.05, 1.0);
  float spot = mix(0.2, 1.0, exp(-pow(length(vWorld.xy - uFocus.xy) / uFocus.z, 2.0)));
  float ao = vLight.g * vLight.g;
  float sun = max(dot(n, uSunDir) * 0.85 + 0.15, 0.0) * mix(0.07, 1.0, vLight.r);
  float back = max(dot(n, uRimDir), 0.0) * mix(0.12, 1.0, smoothstep(0.15, 1.0, h));

  vec3 c = base * (sun * 1.5 * spot + 0.15 * ao + 0.02);
  c += mix(base, rim, 0.35) * rim * back * 0.95 * ao * mix(0.55, 1.0, spot);

  vec3 r = reflect(-v, n);
  float strip = smoothstep(0.2, 0.0, abs(r.x * 0.9 + r.y * 0.45 - 0.42)) * smoothstep(0.1, 0.7, r.z);
  float fres = 0.05 + 0.6 * pow(1.0 - max(dot(n, v), 0.0), 4.0);
  vec3 shine = mix(tip, vec3(1.0), 0.4);
  float lit = mix(0.25, 1.0, vLight.r) * ao;
  c += shine * ggx(n, v, uSunDir, 0.24) * 0.2 * lit * spot;
  c += rim * ggx(n, v, uRimDir, 0.22) * 0.4 * ao * mix(0.1, 1.0, smoothstep(0.15, 1.0, h));
  c += shine * strip * (0.16 + fres) * lit * 0.75 * spot;
  c *= buried;

  c = mix(c, deep * (0.72 + 0.3 * n.z * buried), pressed * 0.9);
  float fog = smoothstep(uFog.x, uFog.y, distance(cameraPosition, vWorld));
  c = mix(c, deep, fog);
  c = c / (1.0 + max(max(c.r, c.g), c.b) * 0.12) * 1.1;
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}
`;
