// The one light studio every chrome surface on the site reflects: hero, headings, services and lab.
export const STUDIO = /* glsl */ `
float softbox(vec3 d, vec3 L, vec3 U, vec2 size, float f){
  L = normalize(L); U = normalize(U - L * dot(U, L));
  float k = dot(d, L);
  if (k <= 0.001) return 0.0;
  vec2 q = abs(vec2(dot(d, U), dot(d, cross(L, U))) / k) - size;
  return (1.0 - smoothstep(-f, f, q.x)) * (1.0 - smoothstep(-f, f, q.y));
}
vec3 spin(vec3 d, float a){ float c = cos(a), s = sin(a); return vec3(c*d.x + s*d.z, d.y, c*d.z - s*d.x); }
// Holographic foil: violet, blue, cyan, with a flash of pink.
vec3 holo(float t){ return vec3(0.62, 0.60, 0.95) + vec3(0.36, 0.30, 0.10) * cos(6.28318 * (t + vec3(0.0, 0.42, 0.72))); }
// Dark room, hard white softboxes, violet and blue edges.
vec3 studio(vec3 d){
  vec3 c = mix(vec3(0.001, 0.001, 0.003), vec3(0.010, 0.010, 0.018), d.y * 0.5 + 0.5);
  c += vec3(1.0, 1.0, 1.06) * 3.4 * softbox(d, vec3(-0.75, 0.5, 0.62), vec3(0.6, 0.0, 0.7), vec2(0.20, 0.95), 0.13);
  c += vec3(0.95, 0.97, 1.10) * 2.2 * softbox(d, vec3(0.15, 1.0, -0.25), vec3(1.0, 0.0, 0.3), vec2(0.85, 0.16), 0.13);
  c += vec3(0.36, 0.42, 1.25) * 4.2 * softbox(d, vec3(0.95, 0.12, 0.30), vec3(0.3, 0.0, -1.0), vec2(0.10, 1.30), 0.06);
  c += vec3(0.80, 0.86, 1.10) * 2.6 * softbox(d, vec3(0.72, 0.42, 0.75), vec3(0.7, 0.0, -0.7), vec2(0.05, 0.80), 0.03);
  c += vec3(0.42, 0.40, 1.00) * 0.45 * softbox(d, vec3(0.1, 0.25, -1.0), vec3(1.0, 0.0, 0.0), vec2(1.60, 0.30), 0.22);
  c += vec3(0.60, 0.28, 1.05) * 0.8 * softbox(d, vec3(0.0, -1.0, 0.45), vec3(1.0, 0.0, 0.0), vec2(1.10, 0.12), 0.10);
  return c;
}
// Bright polished silver for lettering: white sky, dark horizon line, lilac ground.
vec3 silver(vec3 d){
  float y = d.y + 0.10 * sin(d.x * 3.0);
  vec3 sky = mix(vec3(0.42, 0.42, 0.62), vec3(1.12, 1.12, 1.22), smoothstep(0.0, 0.62, y));
  vec3 ground = mix(vec3(0.10, 0.09, 0.20), vec3(0.62, 0.58, 0.95), smoothstep(0.02, 0.85, -y));
  return mix(ground, sky, smoothstep(-0.05, 0.03, y)) + studio(d) * 0.38;
}
// Shared look for inflated chrome lettering. relief = normal.xy, height, coverage. at = -1..1 screen position.
vec3 chromeType(vec4 relief, vec2 at, float turn){
  vec3 n = vec3(relief.xy, sqrt(max(0.0, 1.0 - dot(relief.xy, relief.xy))));
  vec3 v = normalize(vec3(at * vec2(0.55, 0.40), -1.0));
  vec3 r = spin(reflect(v, n), turn);
  float rim = pow(1.0 - n.z, 1.6);
  vec3 c = silver(r);
  c = mix(c, c * holo(at.x * 0.55 + n.y * 0.35 + turn * 0.4) * 1.35, 0.30 + 0.55 * rim);
  return c;
}
// How lettering switches on: a hot filament runs down the middle of each stroke, then swells into chrome.
// k = seconds since this spot was lit. From 1.4 on it returns the chrome untouched.
vec4 ignite(vec4 relief, vec3 chrome, float k){
  float grow = smoothstep(0.28, 1.25, k); grow = 1.0 - (1.0 - grow) * (1.0 - grow);
  float depth = 1.0 - sqrt(max(0.0, 1.0 - relief.z * relief.z)); // 0 at the edge, near 1 on the centre line
  float edge = mix(0.46, -0.16, grow);
  float heat = (1.0 - grow) * (1.0 - grow);
  vec3 c = mix(chrome, vec3(1.7, 1.75, 2.7), heat);
  c += vec3(0.9, 0.95, 1.5) * exp(-pow((k - 0.95) * 5.0, 2.0)) * (1.0 - smoothstep(1.2, 1.4, k));
  return vec4(c, relief.a * smoothstep(0.0, 0.10, k) * smoothstep(edge, edge + 0.16, depth));
}
`;

/**
 * Turns a flat silhouette into inflated-tube relief: Float RGBA of normal.xy, height, coverage.
 * Exact Euclidean distance transform (Felzenszwalb) to the outside, then a semicircular profile.
 */
export function relief(alpha: Uint8ClampedArray | Uint8Array, w: number, h: number) {
  const INF = 1e10, n = Math.max(w, h);
  const d = new Float64Array(w * h);
  for (let i = 0; i < d.length; i++) d[i] = alpha[i] > 127 ? INF : 0;
  const f = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  const pass = (offset: number, stride: number, len: number) => {
    for (let q = 0; q < len; q++) f[q] = d[offset + q * stride];
    let k = 0; v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
    for (let q = 1; q < len; q++) {
      let s: number;
      do { const r = v[k]; s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2; } while (s <= z[k] && --k > -1);
      k++; v[k] = q; z[k] = s; z[k + 1] = Infinity;
    }
    for (let q = 0, j = 0; q < len; q++) { while (z[j + 1] < q) j++; const r = v[j]; d[offset + q * stride] = f[r] + (q - r) ** 2; }
  };
  for (let x = 0; x < w; x++) pass(x, w, h);
  for (let y = 0; y < h; y++) pass(y * w, 1, w);

  // The lettering is monoline, so the deepest point is half a stroke.
  let R = 1;
  for (let i = 0; i < d.length; i++) { d[i] = d[i] >= INF ? 0 : Math.sqrt(d[i]); if (d[i] > R) R = d[i]; }
  let a = new Float32Array(w * h), b = new Float32Array(w * h);
  for (let i = 0; i < a.length; i++) { const t = 1 - Math.min(1, d[i] / R); a[i] = R * Math.sqrt(1 - t * t); }

  // Two box blurs take the pixel stairs out of the slopes.
  const rad = Math.max(1, Math.round(R * 0.14));
  const blur = (stride: number, lines: number, step: number, len: number) => {
    for (let l = 0; l < lines; l++) {
      const o = l * step; let sum = 0;
      for (let q = -rad; q <= rad; q++) sum += a[o + Math.min(len - 1, Math.max(0, q)) * stride];
      for (let q = 0; q < len; q++) {
        b[o + q * stride] = sum / (2 * rad + 1);
        sum += a[o + Math.min(len - 1, q + rad + 1) * stride] - a[o + Math.max(0, q - rad) * stride];
      }
    }
    [a, b] = [b, a];
  };
  for (let i = 0; i < 2; i++) { blur(1, h, w, w); blur(w, w, 1, h); }

  const out = new Float32Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    const gx = (a[y * w + Math.min(w - 1, x + 1)] - a[y * w + Math.max(0, x - 1)]) / 2;
    const gy = (a[Math.min(h - 1, y + 1) * w + x] - a[Math.max(0, y - 1) * w + x]) / 2;
    const l = Math.hypot(gx, gy, 1);
    out[i * 4] = -gx / l; out[i * 4 + 1] = gy / l; // y up
    out[i * 4 + 2] = a[i] / R; out[i * 4 + 3] = alpha[i] / 255;
  }
  return out;
}

/** Draws an SVG's paths into a canvas-sized relief, with padding so edges are not cut. */
export function svgRelief(svg: SVGSVGElement, width: number, pad = 0) {
  const { x, y, width: vw, height: vh } = svg.viewBox.baseVal;
  const s = (width - pad * 2) / vw, w = Math.round(width), h = Math.round(vh * s + pad * 2);
  return paint(w, h, (ctx) => {
    ctx.setTransform(s, 0, 0, s, pad - x * s, pad - y * s);
    svg.querySelectorAll('path').forEach((p) => ctx.fill(new Path2D(p.getAttribute('d')!), 'evenodd'));
  });
}

export function paint(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  draw(ctx);
  const px = ctx.getImageData(0, 0, w, h).data, alpha = new Uint8Array(w * h);
  for (let i = 0; i < alpha.length; i++) alpha[i] = px[i * 4 + 3];
  return { data: relief(alpha, w, h), w, h };
}

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
