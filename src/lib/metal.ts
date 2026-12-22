// Liquid black chrome behind the Lab. Follows the pointer; pauses off-screen; one still frame under reduced motion.
import { STUDIO, reducedMotion } from './chrome';
import { pace } from './motion';

const FRAG = `precision highp float;
uniform vec2 res, mouse; uniform float time, press;
${STUDIO}
float height(vec2 p){
  float t = time * 0.10;
  vec2 q = p * 0.92 + vec2(t * 0.6, 0.0);
  for (float i = 1.0; i < 4.5; i++) {
    q.x += 0.62 / i * sin(i * 1.35 * q.y + t * 1.9 + i * 1.3);
    q.y += 0.50 / i * cos(i * 1.15 * q.x - t * 1.4 + i * 2.1);
  }
  float h = 0.5 * sin(q.x * 1.5 + q.y) + 0.32 * cos(q.y * 2.1 - q.x * 0.6);
  h += 0.030 * sin((q.x + q.y * 0.6) * 21.0) * smoothstep(-0.4, 0.7, h); // brushed strands on the crests
  vec2 m = p - mouse; float d = length(m);
  return h + press * (0.34 * exp(-d * d * 7.0) + 0.07 * sin(d * 20.0 - time * 5.0) * exp(-d * 3.2));
}
void main(){
  vec2 p = (gl_FragCoord.xy * 2.0 - res) / res.y;
  vec2 e = vec2(0.006, 0.0);
  float h = height(p);
  vec3 n = normalize(vec3(h - height(p + e.xy), h - height(p + e.yx), e.x * 1.9));
  vec3 v = normalize(vec3(p * 0.32, -1.0)), r = spin(reflect(v, n), 0.25 * sin(time * 0.12));
  float f = 1.0 - n.z;
  vec3 c = studio(r) * (0.16 + 0.62 * f);
  c += c * holo(h * 0.7 + n.x * 0.3) * 0.35 + holo(h + n.y * 0.4) * pow(f, 3.0) * 0.055;
  c = 1.0 - exp(-c * 1.1);
  gl_FragColor = vec4(pow(c, vec3(0.62)), 1.0);
}`;

export function mountMetal(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
  if (!gl) return;
  const shader = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }'));
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog); gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const u = (n: string) => gl.getUniformLocation(prog, n);
  const uRes = u('res'), uMouse = u('mouse'), uTime = u('time'), uPress = u('press');
  const reduced = reducedMotion();
  let frame = 0, last = 0, t = 14, mx = 0, my = 0, x = 0, y = 0, on = 0, press = 0;
  const draw = () => {
    // Three quarters of CSS resolution is plenty for something this soft.
    const w = Math.round(canvas.clientWidth * 0.75), h = Math.round(canvas.clientHeight * 0.75);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
    gl.uniform2f(uRes, w, h); gl.uniform2f(uMouse, x, y); gl.uniform1f(uTime, t); gl.uniform1f(uPress, press);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const loop = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt * (1 + pace.v * 9);
    const k = 1 - Math.exp(-dt * 5);
    x += (mx - x) * k; y += (my - y) * k; press += (on - press) * k * 0.5;
    draw(); frame = requestAnimationFrame(loop);
  };
  new ResizeObserver(draw).observe(canvas);
  if (reduced) return;
  new IntersectionObserver(([e]) => {
    cancelAnimationFrame(frame);
    if (e.isIntersecting) { last = performance.now(); frame = requestAnimationFrame(loop); }
  }).observe(canvas);
  const host = canvas.parentElement!;
  host.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    mx = ((e.clientX - r.left) * 2 - r.width) / r.height; my = -((e.clientY - r.top) * 2 - r.height) / r.height; on = 1;
  }, { passive: true });
  host.addEventListener('pointerleave', () => { on = 0; });
}
