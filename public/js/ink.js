// The living network on Inside: vs-ink-fluid's solver and film, ported value for
// value, over liquid drops lit like the voice orb. mountInk(root, paths, tick,
// field) returns null where WebGL2 is missing; inside.js then draws plain lines.
// At most 12 drops and 16 threads (the shader's arrays).

 /* ---- shared runtime: WebGL2 context, resize, visibility, pointer spring, CSS-variable props ---- */
 const VS = (root, spec) => {
 const P = spec.prefix, canvas = root.querySelector('canvas');
 const reduce = matchMedia('(prefers-reduced-motion: reduce)');
 const S = { root, canvas, gl: null, w: 1, h: 1, cssW: 1, cssH: 1, dpr: 1, t: spec.t0 || 0, rt: 0, speed: 1, frame: 0, visible: false, lost: false, raf: 0, reduced: reduce.matches, css: {},
 ptr: { x: .5, y: .5, tx: .5, ty: .5, vx: 0, vy: 0, px: .5, py: .5, down: false, inside: false, active: 0, seen: false } };
 const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, premultipliedAlpha: false, powerPreference: 'high-performance' });
 if (!gl) { root.classList.add(P + '-fallback'); return null; }
 S.gl = gl;
 /* colours: any CSS colour string -> linear rgb */
 const cc = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
 const toLin = (v) => (v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4));
 const color = (str) => { cc.clearRect(0, 0, 1, 1); cc.fillStyle = '#000'; cc.fillStyle = str; cc.fillRect(0, 0, 1, 1); const d = cc.getImageData(0, 0, 1, 1).data; return [toLin(d[0] / 255), toLin(d[1] / 255), toLin(d[2] / 255)]; };
 const readVars = () => {
 const cs = getComputedStyle(root);
 for (const [k, def] of Object.entries(spec.vars || {})) {
 const raw = cs.getPropertyValue(`--${P}-${k}`).trim() || String(def);
 S.css[k] = typeof def === 'number' ? (parseFloat(raw) || 0) : color(raw);
 }
 S.speed = S.css.speed != null ? S.css.speed : 1;
 spec.vars && spec.onVars && spec.onVars(S);
 };
 /* GL helpers */
 const VERT = `#version 300 es
void main(){ vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
 S.program = (frag, vert) => {
 const mk = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) console.warn(P, gl.getShaderInfoLog(s)); return s; };
 const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, vert || VERT)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, '#version 300 es\nprecision highp float;\nprecision highp int;\n' + frag)); gl.linkProgram(p);
 const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
 for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name.replace(/\[0\]$/, '')] = gl.getUniformLocation(p, a.name); }
 return { p, u };
 };
 S.target = (w, h, o = {}) => {
 const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
 const half = o.half !== false && S.hf;
 gl.texImage2D(gl.TEXTURE_2D, 0, half ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, half ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
 const f = o.nearest ? gl.NEAREST : gl.LINEAR;
 gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, o.mip ? gl.LINEAR_MIPMAP_LINEAR : f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
 const wrap = o.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
 const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
 gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
 return { t, fb, w, h, mip: !!o.mip };
 };
 S.pair = (w, h, o) => { const a = S.target(w, h, o), b = S.target(w, h, o); return { a, b, w, h, swap() { const x = this.a; this.a = this.b; this.b = x; } }; };
 S.free = (...ts) => ts.forEach((x) => { if (!x) return; if (x.a) { S.free(x.a, x.b); return; } gl.deleteTexture(x.t); gl.deleteFramebuffer(x.fb); });
 /* draw a program into a target (null = screen); tex = {name: target|texture} bound to units in order */
 S.draw = (pr, out, uni = {}, tex = {}) => {
 gl.useProgram(pr.p);
 if (out) { gl.bindFramebuffer(gl.FRAMEBUFFER, out.fb); gl.viewport(0, 0, out.w, out.h); } else { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, S.w, S.h); }
 let unit = 0;
 for (const [k, v] of Object.entries(tex)) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v && v.t !== undefined ? v.t : v); if (pr.u[k]) gl.uniform1i(pr.u[k], unit); unit++; }
 for (const [k, v] of Object.entries(uni)) {
 const l = pr.u[k]; if (!l) continue;
 if (typeof v === 'number') gl.uniform1f(l, v); else if (v.length === 2) gl.uniform2fv(l, v); else if (v.length === 3) gl.uniform3fv(l, v); else if (v.length === 4) gl.uniform4fv(l, v); else gl.uniform3fv(l, v);
 }
 gl.drawArrays(gl.TRIANGLES, 0, 3);
 if (out && out.mip) { gl.bindTexture(gl.TEXTURE_2D, out.t); gl.generateMipmap(gl.TEXTURE_2D); }
 };
 const setup = () => {
 S.hf = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
 gl.getExtension('OES_texture_float_linear');
 gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
 spec.init(S); S.sized = false; readVars(); resize();
 };
 const resize = () => {
 const r = root.getBoundingClientRect(); const scale = (spec.scale ? spec.scale(S) : 1);
 S.cssW = Math.max(1, r.width); S.cssH = Math.max(1, r.height);
 S.dpr = Math.min(window.devicePixelRatio || 1, 2) * scale;
 const w = Math.max(1, Math.round(S.cssW * S.dpr)), h = Math.max(1, Math.round(S.cssH * S.dpr));
 if (w === S.w && h === S.h && S.sized) return;
 S.w = canvas.width = w; S.h = canvas.height = h; S.aspect = w / h; S.sized = true;
 spec.resize && spec.resize(S);
 if (S.reduced) still();
 };
 /* pointer: a spring toward the finger/mouse, in root-normalised coords (0..1, y up) */
 const P_ = S.ptr;
 const at = (cx, cy) => { const r = root.getBoundingClientRect(); P_.tx = (cx - r.left) / Math.max(1, r.width); P_.ty = 1 - (cy - r.top) / Math.max(1, r.height); P_.inside = P_.tx >= 0 && P_.tx <= 1 && P_.ty >= 0 && P_.ty <= 1; if (!P_.seen) { P_.x = P_.px = P_.tx; P_.y = P_.py = P_.ty; P_.seen = true; } P_.active = 1; P_.last = performance.now(); };
 addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch') at(e.clientX, e.clientY); }, { passive: true });
 addEventListener('pointerdown', (e) => { at(e.clientX, e.clientY); if (P_.inside) { P_.down = true; spec.press && spec.press(S, true); } }, { passive: true });
 addEventListener('pointerup', () => { if (P_.down) { P_.down = false; spec.press && spec.press(S, false); } }, { passive: true });
 addEventListener('pointercancel', () => { if (P_.down) { P_.down = false; spec.press && spec.press(S, false); } }, { passive: true });
 addEventListener('touchstart', (e) => { const t = e.touches[0]; if (t) { P_.seen = false; at(t.clientX, t.clientY); } }, { passive: true });
 addEventListener('touchmove', (e) => { const t = e.touches[0]; if (t) at(t.clientX, t.clientY); }, { passive: true });
 const stepPtr = (dt) => {
 P_.px = P_.x; P_.py = P_.y;
 const k = spec.ptrSpring || [170, 26]; const n = Math.ceil(dt / (1 / 120));
 for (let i = 0; i < n; i++) { const h = dt / n; P_.vx += ((P_.tx - P_.x) * k[0] - P_.vx * k[1]) * h; P_.vy += ((P_.ty - P_.y) * k[0] - P_.vy * k[1]) * h; P_.x += P_.vx * h; P_.y += P_.vy * h; }
 P_.active = Math.max(0, P_.active - dt * .6);
 };
 /* loop: only while on screen, tab visible and context alive */
 let last = 0;
 const loop = (now) => {
 S.raf = 0; if (!canRun()) return;
 const dt = last ? Math.min(.05, (now - last) / 1000) : 1 / 60; last = now;
 stepPtr(dt); S.t += dt * S.speed; S.rt += dt; S.frame++;
 spec.frame(S, dt);
 schedule();
 };
 const canRun = () => S.visible && !document.hidden && !S.lost && !S.reduced;
 const schedule = () => { if (!S.raf && canRun()) { S.raf = requestAnimationFrame(loop); } else if (!canRun()) last = 0; };
 const still = () => { if (S.lost) return; (spec.still || ((s) => spec.frame(s, 1 / 60)))(S); };
 new ResizeObserver(resize).observe(root);
 new IntersectionObserver((es) => { S.visible = es[es.length - 1].isIntersecting; schedule(); }, { rootMargin: '64px' }).observe(root);
 document.addEventListener('visibilitychange', schedule);
 reduce.addEventListener('change', () => { S.reduced = reduce.matches; S.reduced ? still() : schedule(); });
 new MutationObserver(() => { readVars(); if (S.reduced) still(); }).observe(root, { attributes: true, attributeFilter: ['style', 'class'] });
 matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { readVars(); if (S.reduced) still(); });
 root.addEventListener(P + ':refresh', () => { readVars(); if (S.reduced) still(); });
 canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); S.lost = true; if (S.raf) cancelAnimationFrame(S.raf); S.raf = 0; });
 canvas.addEventListener('webglcontextrestored', () => { S.lost = false; setup(); schedule(); });
 S.api = { press: (on) => spec.press && spec.press(S, on) };
 setup();
 if (S.reduced) still();
 root.classList.add(P + '-ready');
 return S;
 };

 const SIM = {
 advect: `uniform sampler2D uVel, uSrc; uniform vec2 uTexel; uniform float uDt, uDiss; out vec4 o;
 void main(){ vec2 uv = gl_FragCoord.xy * uTexel; vec2 c = uv - uDt * texture(uVel, uv).xy * uTexel; o = uDiss * texture(uSrc, c); }`,
 advectDye: `uniform sampler2D uVel, uSrc; uniform vec2 uTexel, uVelTexel; uniform float uDt, uDiss, uFade; out vec4 o;
 void main(){ vec2 uv = gl_FragCoord.xy * uTexel; vec2 c = uv - uDt * texture(uVel, uv).xy * uVelTexel; o = max(uDiss * texture(uSrc, c) - uFade, 0.); }`,
 splat: `uniform sampler2D uTarget; uniform vec2 uPoint, uTexel; uniform vec3 uColor; uniform float uRadius, uAspect; out vec4 o;
 void main(){ vec2 uv = gl_FragCoord.xy * uTexel; vec2 p = uv - uPoint; p.x *= uAspect; vec3 s = exp(-dot(p, p) / uRadius) * uColor; o = vec4(texture(uTarget, uv).xyz + s, 1.); }`,
 curl: `uniform sampler2D uVel; uniform vec2 uTexel; out vec4 o;
 void main(){ vec2 uv = gl_FragCoord.xy * uTexel; float L = texture(uVel, uv - vec2(uTexel.x, 0.)).y, R = texture(uVel, uv + vec2(uTexel.x, 0.)).y, T = texture(uVel, uv + vec2(0., uTexel.y)).x, B = texture(uVel, uv - vec2(0., uTexel.y)).x;
 o = vec4(.5 * (R - L - T + B), 0., 0., 1.); }`,
 vort: `uniform sampler2D uVel, uCurl; uniform vec2 uTexel; uniform float uCurlK, uDt; out vec4 o;
 void main(){ vec2 uv = gl_FragCoord.xy * uTexel; float L = texture(uCurl, uv - vec2(uTexel.x, 0.)).x, R = texture(uCurl, uv + vec2(uTexel.x, 0.)).x, T = texture(uCurl, uv + vec2(0., uTexel.y)).x, B = texture(uCurl, uv - vec2(0., uTexel.y)).x, C = texture(uCurl, uv).x;
 vec2 f = .5 * vec2(abs(T) - abs(B), abs(R) - abs(L)); f /= length(f) + .0001; f *= uCurlK * C; f.y *= -1.;
 vec2 v = texture(uVel, uv).xy + f * uDt; o = vec4(clamp(v, -1000., 1000.), 0., 1.); }`,
 div: `uniform sampler2D uVel; uniform vec2 uTexel; out vec4 o;
 void main(){ vec2 uv = gl_FragCoord.xy * uTexel; float L = texture(uVel, uv - vec2(uTexel.x, 0.)).x, R = texture(uVel, uv + vec2(uTexel.x, 0.)).x, T = texture(uVel, uv + vec2(0., uTexel.y)).y, B = texture(uVel, uv - vec2(0., uTexel.y)).y;
 vec2 C = texture(uVel, uv).xy; if (uv.x - uTexel.x < 0.) L = -C.x; if (uv.x + uTexel.x > 1.) R = -C.x; if (uv.y + uTexel.y > 1.) T = -C.y; if (uv.y - uTexel.y < 0.) B = -C.y;
 o = vec4(.5 * (R - L + T - B), 0., 0., 1.); }`,
 press: `uniform sampler2D uP, uDiv; uniform vec2 uTexel; out vec4 o;
 void main(){ vec2 uv = gl_FragCoord.xy * uTexel; float L = texture(uP, uv - vec2(uTexel.x, 0.)).x, R = texture(uP, uv + vec2(uTexel.x, 0.)).x, T = texture(uP, uv + vec2(0., uTexel.y)).x, B = texture(uP, uv - vec2(0., uTexel.y)).x;
 o = vec4((L + R + B + T - texture(uDiv, uv).x) * .25, 0., 0., 1.); }`,
 grad: `uniform sampler2D uP, uVel; uniform vec2 uTexel; out vec4 o;
 void main(){ vec2 uv = gl_FragCoord.xy * uTexel; float L = texture(uP, uv - vec2(uTexel.x, 0.)).x, R = texture(uP, uv + vec2(uTexel.x, 0.)).x, T = texture(uP, uv + vec2(0., uTexel.y)).x, B = texture(uP, uv - vec2(0., uTexel.y)).x;
 o = vec4(texture(uVel, uv).xy - vec2(R - L, T - B), 0., 1.); }`,
 scale: `uniform sampler2D uT; uniform vec2 uTexel; uniform float uK; out vec4 o; void main(){ o = uK * texture(uT, gl_FragCoord.xy * uTexel); }`,
 };
 /* the surface: the component's film over a breathing body instead of a pond */
 const VIEW = `
uniform sampler2D uDye, uVel; uniform vec2 uRes, uDyeTexel; uniform vec3 uWater, uInk, uAccent; uniform float uTime, uRings, uFrame, uBreath, uBody; uniform vec3 uN[12], uK[12], uA[16], uB[16], uC[16]; out vec4 o;
float h12(vec2 p){ vec3 a = fract(p.xyx * .1031); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h12(i), h12(i + vec2(1, 0)), f.x), mix(h12(i + vec2(0, 1)), h12(i + 1.), f.x), f.y); }
vec3 toSRGB(vec3 c){ c = max(c, 0.); return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
float sm(float a, float b, float k){ float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
float cap(vec2 p, vec2 a, vec2 b, float r){ vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0., 1.)) - r; }
float ell(vec2 p, vec2 r){ float k = length(p / r); return k * (k - 1.) / max(length(p / (r * r)), 1e-4); }
// the body, in units of the canvas height: x from the middle, y down. Breath widens the ribs.
float body(vec2 p){
 float b = uBreath; p.x = abs(p.x);
 float d = ell(p - vec2(0., .125), vec2(.083, .108));
 d = sm(d, cap(p, vec2(0., .2), vec2(0., .3), .040), .045);
 d = sm(d, cap(p, vec2(0., .345), vec2(.142, .372), .056), .07);
 d = sm(d, ell(p - vec2(0., .49), vec2(.158 + b * .008, .19 + b * .004)), .06);
 d = sm(d, ell(p - vec2(0., .70), vec2(.128, .19)), .06);
 d = sm(d, cap(p, vec2(0., .90), vec2(.078, .92), .092), .10);
 d = sm(d, cap(p, vec2(.176, .385), vec2(.218, .66), .036), .022);
 return sm(d, cap(p, vec2(.218, .66), vec2(.205, .98), .029), .03);
}
// distance to a quadratic curve, and how far along it (after Quilez)
vec2 bez(vec2 pos, vec2 A, vec2 B, vec2 C){
 vec2 a = B - A, b = A - 2. * B + C, c = a * 2., d = A - pos; float kk = 1. / max(dot(b, b), 1e-6), kx = kk * dot(a, b), ky = kk * (2. * dot(a, a) + dot(d, b)) / 3., kz = kk * dot(d, a);
 float P = ky - kx * kx, P3 = P * P * P, Q = kx * (2. * kx * kx - 3. * ky) + kz, h = Q * Q + 4. * P3;
 if (h >= 0.) { h = sqrt(h); vec2 x = (vec2(h, -h) - Q) * .5, u = sign(x) * pow(abs(x), vec2(1. / 3.)); float t = clamp(u.x + u.y - kx, 0., 1.); vec2 e = d + (c + b * t) * t; return vec2(length(e), t); }
 float z = sqrt(-P), v = acos(clamp(Q / (P * z * 2.), -1., 1.)) / 3., m = cos(v), n = sin(v) * 1.732050808; vec2 t = clamp(vec2(m + m, -n - m) * z - kx, 0., 1.);
 vec2 e1 = d + (c + b * t.x) * t.x, e2 = d + (c + b * t.y) * t.y; float d1 = dot(e1, e1), d2 = dot(e2, e2); return d1 < d2 ? vec2(sqrt(d1), t.x) : vec2(sqrt(d2), t.y);
}
// the network: every lit thing is a drop, every link a thread that swells where it joins. x distance, y local radius, z rose
float fire = 0.;
vec3 net(vec2 p){
 fire = 0.;
 float D = 9., R = 0., rw = 1e-6, wt = 1e-5, ro = 0.;
 for (int i = 0; i < 16; i++) { float w = uA[i].z; if (w < .02) continue; vec2 b = bez(p, uA[i].xy, uC[i].xy, uB[i].xy); float e = abs(2. * b.y - 1.);
  float rad = w * uC[i].z * (1. + .5 * sin(b.y * 14. - uTime * 2.4) * .35 + 1.5 * e * e * e * e); float d = b.x - rad; float k = exp(-max(d, 0.) * 60.) * .6, s = b.y - fract(uTime / 2.6 - float(i) * .23) * 1.3 + .15; fire += w * exp(-s * s * 260.) * exp(-max(d, 0.) * 90.); ro += uB[i].z * k; wt += k; float kr = exp(-clamp(d, -.12, .12) * 70.); R += max(rad, .004) * kr; rw += kr; D = sm(D, d, .022); }
 for (int i = 0; i < 12; i++) { vec2 q = p - uN[i].xy; float r = uN[i].z, a = length(q); if (a > r + .12) continue; vec2 u = q / max(a, 1e-4);
  float d = a - r * (1. + .07 * (vn(u * 1.7 + float(i) * 7. + uTime * .45) - .5) * (1. + uK[i].z) + .02 * uK[i].z * uBreath), k = exp(-max(d, 0.) * 60.); ro += uK[i].x * k; wt += k;
  float kr = exp(-clamp(d, -.12, .12) * 70.); R += r * kr; rw += kr; D = mix(min(D, d), sm(D, d, .05), uK[i].y); }
 return vec3(D, max(R / rw, .004), ro / wt);
}
void main(){
 vec2 uv = gl_FragCoord.xy / uRes; float asp = uRes.x / uRes.y;
 vec2 p = vec2((uv.x - .5) * asp, 1. - uv.y);
 vec4 D = texture(uDye, uv);
 vec2 e = uDyeTexel * 1.5;
 vec2 grad = vec2(texture(uDye, uv + vec2(e.x, 0.)).r + texture(uDye, uv + vec2(e.x, 0.)).g - texture(uDye, uv - vec2(e.x, 0.)).r - texture(uDye, uv - vec2(e.x, 0.)).g,
  texture(uDye, uv + vec2(0., e.y)).r + texture(uDye, uv + vec2(0., e.y)).g - texture(uDye, uv - vec2(0., e.y)).r - texture(uDye, uv - vec2(0., e.y)).g);
 float sd = body(p), low = 1. - smoothstep(.86, 1., p.y); // the figure dissolves at the hips
 float px = 1.5 / uRes.y, in_ = (1. - smoothstep(-px, px, sd)) * low;
 // a warm membrane: light at the skin, faint tissue that drifts with the breath
 vec2 q = p * 7. + vec2(0., uTime * .05); q += 1.6 * vec2(vn(q + uTime * .06), vn(q.yx + 9. - uTime * .05));
 float vein = pow(1. - abs(vn(q) * 2. - 1.), 9.);
 float skin = exp(sd * 34.), deep = smoothstep(0., -.11, sd);
 vec3 flesh = mix(vec3(.66, .36, .36), vec3(.90, .77, .72), smoothstep(.0, -.05, sd));
 flesh = mix(flesh, vec3(.86, .62, .60), deep * (.45 + .18 * uBreath));
 flesh = mix(flesh, vec3(.60, .20, .25), vein * .55 * deep);
 flesh += vec3(1., .97, .92) * .10 * smoothstep(.02, .0, abs(sd + .022)) * step(p.x, 0.);
 vec3 water = mix(uWater, vec3(.86, .66, .60), exp(-max(sd, 0.) * 30.) * (.42 + .22 * uBreath) * low);
 water = mix(uWater, mix(water, flesh, in_), uBody);
 // liquid glass, lit like vs-voice-orb: a pale body, slow ribs, a bright rim, one soft highlight
 vec3 nt = net(p); float ns = nt.x, inn = 1. - smoothstep(-px, px, ns), th = clamp(-ns / nt.y, 0., 1.), hz = sqrt(max(1. - (1. - th) * (1. - th), 0.));
 vec3 tint = mix(uAccent, uInk, nt.z), pale = mix(vec3(.95, .92, .89), tint, .42);
 vec2 g2 = vec2(dFdx(ns), -dFdy(ns)); g2 /= length(g2) + 1e-6; vec3 nn = normalize(vec3(g2 * (1. - th), hz + .02));
 vec2 w2 = p * 9. + vec2(uTime * .10, -uTime * .07); w2 += 1.9 * vec2(vn(w2 + uTime * .12), vn(w2.yx + 5. - uTime * .1)); float rib = pow(1. - abs(vn(w2) * 2. - 1.), 7.);
 vec3 glass = mix(pale, tint * .82, .85 * pow(1. - hz, 1.5)); glass = mix(glass, vec3(1.), rib * .62 * hz); glass += vec3(1., .97, .95) * pow(max(dot(nn, normalize(vec3(-.45, -.6, .66))), 0.), 26.) * .55;
 water = mix(water, mix(water, tint, .55), exp(-max(ns, 0.) * 42.) * (.32 + .22 * uBreath) * (1. - inn));
 water = mix(water, glass, inn * .96);
 float hold = mix(.10 + .22 * uBody * in_, 1., 1. - smoothstep(-.002, .012, ns)); // pigment lives in the network
 D *= hold;
 // film, from vs-ink-fluid: dense pigment is solid, thin pigment breaks into rings along its density contours
 float d = max(D.r, 0.), a = max(D.g, 0.);
 float cd = (1. - exp(-d * 3.4)) * smoothstep(.01, .08, d), ca = (1. - exp(-a * 3.4)) * smoothstep(.01, .08, a);
 float td = smoothstep(.03, .1, d) * (1. - smoothstep(.4, 1., d)), ta = smoothstep(.03, .1, a) * (1. - smoothstep(.4, 1., a));
 cd *= 1. - td * smoothstep(.3, .8, .5 + .5 * sin(d * 40. + a * 12.)) * .5 * uRings;
 ca *= 1. - ta * smoothstep(.3, .8, .5 + .5 * sin(a * 40. + d * 12.)) * .5 * uRings;
 vec3 col = mix(water, uAccent, ca * .9);
 col = mix(col, uInk, cd * .9);
 // where the two pigments share water, the colour deepens: that is the overlap
 float both = smoothstep(.10, .55, min(cd, ca));
 col = mix(col, vec3(.115, .012, .045), both * .80);
 col = mix(col, vec3(1.), inn * (.30 * rib * hz + .45 * pow(max(dot(nn, normalize(vec3(-.45, -.6, .66))), 0.), 30.)));
 col = mix(col, mix(tint, vec3(1.), .35), inn * pow(1. - hz, 3.) * .5);
 vec3 n = normalize(vec3(-grad * 7., 1.));
 col += vec3(1., .98, .94) * pow(max(dot(reflect(vec3(0., 0., -1.), n), normalize(vec3(-.35, .5, 1.))), 0.), 60.) * .10 * smoothstep(.05, .3, d + a);
 // a pulse fires down each thread, from what acts to what it reaches
 col = mix(col, vec3(1., .985, .94), clamp(fire, 0., 1.) * (.25 * exp(-max(ns, 0.) * 40.) + .7 * inn));
 // the canvas has no visible edge: everything returns to the page colour there
 vec2 ed = min(uv, 1. - uv) * uRes; col = mix(uWater, col, smoothstep(0., 26. * uRes.y / 700., min(ed.x, ed.y)));
 o = vec4(clamp(toSRGB(col), 0., 1.), 1.);
}
`;
 // vsInk.mount: same runtime, solver and film as vs-ink-fluid. Instead of random drops, pigment is carried along given paths.
 export function mountInk(root, paths, tick, field) {
 let P = {}, vel, dye, prs, divT, curlT, sw = 1, sh = 1, dw = 1, dh = 1, queue = [], ok = true, beat = 0;
 const splat = (x, y, vx, vy, ink, accent, r) => queue.push([x, y, vx, vy, ink, accent, r]);
 // a drop: a dense centre and a radial push, so it blooms (from the component, smaller)
 const drop = (x, y, s, rose) => { splat(x, y, 0, 0, rose ? 1.5 * s : 0, rose ? 0 : 1.5 * s, .0016 * s); const o0 = Math.random() * 6.283;
 for (let i = 0; i < 16; i++) { const a = o0 + (i + (Math.random() - .5) * .5) / 16 * 6.283, v = (90 + Math.random() * 50) * s; splat(x + Math.cos(a) * .014, y + Math.sin(a) * .014, Math.cos(a) * v, Math.sin(a) * v, 0, 0, .0016 * s); } };
 const breath = (t) => .5 - .5 * Math.cos(t * 6.283 / 4.6);
 // every lit path carries two beads of pigment, one after the other; second-hand effects start later and run thinner
 const carry = (S, dt) => { for (const l of paths()) { const T = 2.6; for (let k = 0; k < 2; k++) {
 const u = ((S.t - l.t0 - l.delay) / T - k * .5); if (u < 0) continue; const f = u % 1, m = 1 - f;
 const x = m * m * l.a[0] + 2 * m * f * l.c[0] + f * f * l.b[0], y = m * m * l.a[1] + 2 * m * f * l.c[1] + f * f * l.b[1];
 const vx = 2 * m * (l.c[0] - l.a[0]) + 2 * f * (l.b[0] - l.c[0]), vy = 2 * m * (l.c[1] - l.a[1]) + 2 * f * (l.b[1] - l.c[1]);
 const g = l.w * dt * 60, i = .085 * g * (.35 + .65 * f); splat(x, 1 - y, vx * sw / T * .22 * g, -vy * sh / T * .22 * g, l.rose ? i : 0, l.rose ? 0 : i, .00055 + .0011 * f * l.w); } } };
 // the drop in the middle keeps turning, so what arrives there mixes
 const stir = (S, dt) => { const c = field().centre; if (!c) return; const g = dt * 60, a = S.t * 1.3; for (let i = 0; i < 2; i++) { const b = a + i * 3.1416; splat(c[0] + Math.cos(b) * c[2] * .55 * sh / sw, 1 - c[1] + Math.sin(b) * c[2] * .55, -Math.sin(b) * 3.4 * g, Math.cos(b) * 3.4 * g, 0, 0, .0012); } };
 const S = VS(root, {
 prefix: 'vs-ink-fluid',
 vars: { water: '#eceeea', ink: '#db7189', accent: '#e0a86a', speed: 1, rings: .8, stir: .6, fade: 1 },
 scale: () => .75,
 init(S) { if (!S.hf) { ok = false; root.classList.add('vs-ink-fluid-fallback'); return; } for (const [k, f] of Object.entries(SIM)) P[k] = S.program(f); P.view = S.program(VIEW); },
 resize(S) { if (!ok) return; const had = dye; S.free(vel, prs, divT, curlT); const a = S.cssW / S.cssH, base = 96;
 sw = Math.round(a >= 1 ? base * a : base); sh = Math.round(a >= 1 ? base : base / a); const db = Math.min(640, Math.round(Math.max(S.cssW, S.cssH) * .8)); dw = Math.round(a >= 1 ? db : db * a); dh = Math.round(a >= 1 ? db / a : db);
 vel = S.pair(sw, sh); prs = S.pair(sw, sh); divT = S.target(sw, sh); curlT = S.target(sw, sh); dye = S.pair(dw, dh); queue.length = 0;
 // a taller or shorter box keeps its pigment and is drawn at once, so it never blinks
 if (had) { S.draw(P.scale, dye.a, { uTexel: [1 / dw, 1 / dh], uK: 1 }, { uT: had.a }); S.free(had); if (S.frame && field().N) render(S); } },
 frame(S, dt) { if (!ok || S.cssW < 20) return; const Q = S.ptr, mx = Q.x - Q.px, my = Q.y - Q.py, k = S.css.stir;
 if (Q.inside && mx * mx + my * my > 1e-8) splat(Q.x, Q.y, Math.max(-600, Math.min(600, mx / dt * sw * .6 * k)), Math.max(-600, Math.min(600, my / dt * sh * .6 * k)), 0, 0, .0016);
 tick(dt, S.t); carry(S, dt); stir(S, dt); step(S, dt); render(S); },
 still(S) { if (!ok || S.cssW < 20) return; for (let i = 0; i < 200; i++) { S.t += 1 / 60; carry(S, 1 / 60); step(S, 1 / 60); } render(S); },
 });
 if (!S || !ok) return null;
 function step(S, dt) {
 const tx = [1 / sw, 1 / sh], dtx = [1 / dw, 1 / dh];
 for (const [x, y, vx, vy, ink, acc, r] of queue) {
 S.draw(P.splat, vel.b, { uPoint: [x, y], uTexel: tx, uColor: [vx, vy, 0], uRadius: r, uAspect: sw / sh }, { uTarget: vel.a }); vel.swap();
 if (ink > 0 || acc > 0) { S.draw(P.splat, dye.b, { uPoint: [x, y], uTexel: dtx, uColor: [ink, acc, 0], uRadius: r * .7, uAspect: dw / dh }, { uTarget: dye.a }); dye.swap(); }
 }
 queue.length = 0;
 if (dt <= 0) return;
 S.draw(P.curl, curlT, { uTexel: tx }, { uVel: vel.a });
 S.draw(P.vort, vel.b, { uTexel: tx, uCurlK: 4, uDt: dt }, { uVel: vel.a, uCurl: curlT }); vel.swap();
 S.draw(P.div, divT, { uTexel: tx }, { uVel: vel.a });
 S.draw(P.scale, prs.b, { uTexel: tx, uK: .8 }, { uT: prs.a }); prs.swap();
 for (let i = 0; i < 20; i++) { S.draw(P.press, prs.b, { uTexel: tx }, { uP: prs.a, uDiv: divT }); prs.swap(); }
 S.draw(P.grad, vel.b, { uTexel: tx }, { uP: prs.a, uVel: vel.a }); vel.swap();
 S.draw(P.advect, vel.b, { uTexel: tx, uDt: dt, uDiss: Math.pow(.972, dt * 60) }, { uVel: vel.a, uSrc: vel.a }); vel.swap();
 S.draw(P.advectDye, dye.b, { uTexel: dtx, uVelTexel: tx, uDt: dt, uDiss: Math.pow(1 - (.0004 + Math.max(0, S.css.fade) * .0064), dt * 60), uFade: .00088 * Math.max(0, S.css.fade) * dt * 60 }, { uVel: vel.a, uSrc: dye.a }); dye.swap();
 }
 function render(S) {
 S.draw(P.view, null, { uRes: [S.w, S.h], uDyeTexel: [1 / dw, 1 / dh], uWater: S.css.water, uInk: S.css.ink, uAccent: S.css.accent, uTime: S.t, uRings: S.css.rings, uFrame: 0, uBreath: S.reduced ? .5 : breath(S.t), uBody: field().body, uN: field().N, uK: field().K, uA: field().A, uB: field().B, uC: field().C }, { uDye: dye.a, uVel: vel.a });
 }
 return { drop: (x, y, s, rose) => drop(x, 1 - y, s, rose), now: () => S.t, redraw: () => { if (S.reduced && ok && S.cssW > 20) { S.free(vel, dye); vel = S.pair(sw, sh); dye = S.pair(dw, dh); for (let i = 0; i < 200; i++) { S.t += 1 / 60; carry(S, 1 / 60); step(S, 1 / 60); } render(S); } } };
 }
