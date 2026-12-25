// The voice orb on Today and in Talk to me: vs-voice-orb, ported value for value
// from the component Krish supplied. mountOrb(el) returns { setState, setLevel,
// destroy }. The level comes from the real recorder; nothing here opens the mic
// unless listen() is called. Falls back to a painted orb without WebGL.
 const reduce = matchMedia('(prefers-reduced-motion: reduce)');

 const VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
 const FS = `precision highp float;
uniform vec2 uRes; uniform float uT, uWT, uAmp, uLow, uHigh, uWob, uState, uPress;
uniform vec3 uA, uB; uniform vec2 uLight;
float h3(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
 return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
 mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p){ float a = .5, s = 0.; for (int i = 0; i < 2; i++){ s += a * n3(p); p = p * 2.07 + vec3(1.7, 9.2, 3.1); a *= .45; } return s / .725; }
void main(){
 float S = .5 * min(uRes.x, uRes.y);
 vec2 p = (gl_FragCoord.xy - .5 * uRes) / S;
 float r = length(p); vec2 dir = p / max(r, 1e-4);
 float px = 1.2 / S;
 // silhouette: seamless noise around the rim, bigger with level; highs add fine ripple
 float w1 = n3(vec3(dir * 1.5, uWT * .5)) - .5;
 float w2 = n3(vec3(dir * 3.2 + 7., uWT * 1.4)) - .5;
 float R = .63 * (1. + uAmp * .085 + uLow * .035) * (1. - uPress * .04);
 float edge = R + w1 * (.012 + uWob * .075) + w2 * (.004 + uHigh * .04);
 float inside = 1. - smoothstep(edge - px, edge + px, r);
 float side = clamp(.5 + .5 * dot(dir, vec2(.72, -.69)) + (uState - .5) * .55, 0., 1.);
 vec3 gcol = mix(uA, uB, smoothstep(.15, .85, side));
 float d = max(r - edge, 0.);
 float glow = exp(-d * (9. - uAmp * 3.)) * (.2 + uAmp * .5) + exp(-d * 28.) * .18;
 glow *= smoothstep(1., .72, r);
 vec3 col = gcol * glow; float alpha = glow;
 if (r < edge + 2. * px) {
 vec2 q = p / edge; float rr = min(dot(q, q), 1.);
 float z = sqrt(1. - rr);
 vec3 n = vec3(q, z);
 // flow lives on the sphere: a slow vortex (faster near the core), refracted toward the rim, domain-warped
 float t = uT;
 float sw = t * .22 + sin(t * .37) * 1.4 * (1.15 - rr); // rigid spin + a bounded twist (never winds up)
 vec2 qs = mat2(cos(sw), -sin(sw), sin(sw), cos(sw)) * q;
 vec3 sp = vec3(qs * (1.05 - .25 * z), z * .6) * 1.15;
 vec3 wa = vec3(fbm(sp + vec3(0., 0., t)), fbm(sp + vec3(5.2, 1.3, -t * .8)), fbm(sp + vec3(-3.1, 7.7, t * .6)));
 float f = fbm(sp * .85 + (wa - .5) * (2.1 + uLow * 1.8) + vec3(t * .3, -t * .2, 0.));
 // a second, deeper layer at another scale for parallax depth
 float g = fbm(vec3(qs * 1.9, z) + (wa.zxy - .5) * 1.6 - vec3(0., t * .4, t * .2));
 // two lights: cold from the top-left, warm from the bottom-right; the state leans the balance.
 // The split is large-scale and soft, so it never reads as land and sea.
 float lean = dot(q, vec2(.72, -.69)) * .9 + (uState - .5) * 1.3 + (wa.x - .5) * 1.4;
 float m = smoothstep(-.75, .75, lean);
 vec3 body = mix(uA, uB, m), other = mix(uA, uB, 1. - m * .6);
 float veil = pow(smoothstep(.4, .85, f), 1.4);
 float rib = pow(max(1. - abs(sin(f * 7. + dot(qs, vec2(1.6, .9)) * 2.2 + wa.y * 2. - t * 1.3)), 0.), 9.);
 float rib2 = pow(max(1. - abs(sin(g * 9. - dot(qs, vec2(-.8, 1.4)) * 2.6 + t * .9)), 0.), 14.);
 vec3 c = mix(uA, uB, clamp(.5 + lean * .45, 0., 1.)) * 1.45; // light ground: luminous glass, not dark
 c += uA * smoothstep(.45, .9, g) * .14 * (1. - uState * .6); // cold haze in the deep layer
 vec3 vc = mix(uA * .9, body, veil); // dim light leans cold, never brown
 c += vc * veil * (.85 + uAmp * .5);
 float ribSoft = pow(max(1. - abs(sin(f * 7. + dot(qs, vec2(1.6, .9)) * 2.2 + wa.y * 2. - t * 1.3)), 0.), 2.5);
 c += body * ribSoft * (.1 + uAmp * .12);
 c += mix(body, vec3(1.), .35) * rib * (.7 + uAmp * .6 + uHigh * .6);
 c += mix(other, vec3(1.), .2) * rib2 * (.18 + uHigh * .7);
 // pools of light where each colour enters the glass
 vec2 c1 = vec2(-.4, .42) + .1 * vec2(sin(t * 1.3), cos(t * 1.1));
 vec2 c2 = vec2(.42, -.42) + .1 * vec2(cos(t * 1.2), sin(t * .9));
 c += uA * exp(-dot(q - c1, q - c1) * 3.) * (.28 + (1. - uState) * .3);
 c += uB * exp(-dot(q - c2, q - c2) * 3.) * (.28 + uState * .3);
 c *= .75 + .4 * pow(max(1. - z, 0.), .8);
 // rim: fresnel light in the local colour
 float fres = pow(max(1. - z, 0.), 2.2);
 c += mix(gcol, vec3(1.), .25) * fres * (1. + uAmp * 1.1);
 // soft specular, follows the pointer a little
 vec3 L = normalize(vec3(-.45 + uLight.x * .35, .55 + uLight.y * .35, .75));
 float s1 = pow(max(dot(reflect(-L, n), vec3(0., 0., 1.)), 0.), 28.);
 c += vec3(1.) * s1 * .35;
 c = mix(1. - exp(-c * 1.25), vec3(1.), .16);
 col = mix(col, c, inside); alpha = mix(alpha, 1., inside);
 }
 float dn = (h3(vec3(gl_FragCoord.xy, uT)) - .5) / 255.;
 alpha = clamp(alpha, 0., 1.);
 gl_FragColor = vec4(min(col + dn, vec3(alpha)), alpha);
}`;

 const rgb = s => {
 s = (s || '').trim();
 let m = s.match(/^#([0-9a-f]{3})$/i);
 if (m) return m[1].split('').map(c => parseInt(c + c, 16) / 255);
 m = s.match(/^#([0-9a-f]{6})/i);
 if (m) return [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16) / 255);
 m = s.match(/rgba?\(([^)]+)\)/);
 if (m) return m[1].split(/[ ,/]+/).slice(0, 3).map(v => parseFloat(v) / 255);
 return null;
 };
 // semi-implicit spring
 const sp = (x, k, c) => ({ x, v: 0, g: x, k, c });
 const step = (s, h) => { s.v += (-s.k * (s.x - s.g) - s.c * s.v) * h; s.x += s.v * h; };

 // a speech-like demo signal: syllables with attack/decay, phrase pauses, consonant bursts
 function synth() {
 let t0 = 0, syl = null, phrase = 0;
 const R = (a, b) => a + Math.random() * (b - a);
 const next = t => {
 const pause = phrase > 2 && Math.random() < .2;
 phrase = pause ? 0 : phrase + 1;
 const gap = pause ? R(.32, .7) : R(.025, .09);
 const start = t + gap, dur = R(.1, .26);
 return { start, end: start + dur, dur, peak: (phrase === 1 ? R(.8, 1) : R(.45, .9)), fric: Math.random() < .4 };
 };
 return t => {
 if (!syl) { t0 = t; syl = next(t); }
 if (t > syl.end + .06) syl = next(t);
 const u = (t - syl.start) / syl.dur;
 let env = 0;
 if (u > 0 && u < 1) env = Math.min(1, u / .14) * Math.pow(1 - u, .7);
 else if (u >= 1) env = Math.exp(-(t - syl.end) * 40) * 0;
 const vib = .9 + .1 * Math.sin(t * 34);
 const level = syl.peak * env * vib;
 const burst = syl.fric && u > -.04 && u < .18 ? (1 - Math.abs(u - .07) / .11) : 0;
 return { level, low: level * (.75 + .25 * Math.sin(t * 7.3 + t0)), high: Math.max(0, burst) * .9 + level * .3 };
 };
 }

 function makeAnalyser(ctx) {
 const a = ctx.createAnalyser(); a.fftSize = 1024; a.smoothingTimeConstant = .5;
 return { a, td: new Float32Array(a.fftSize), fd: new Uint8Array(a.frequencyBinCount), src: null };
 }
 function readAnalyser(A) {
 const { a, td, fd } = A;
 a.getFloatTimeDomainData(td); a.getByteFrequencyData(fd);
 let s = 0; for (let i = 0; i < td.length; i++) s += td[i] * td[i];
 const rms = Math.sqrt(s / td.length);
 const level = Math.min(1, Math.max(0, (20 * Math.log10(rms + 1e-7) + 56) / 40));
 const hz = a.context.sampleRate / a.fftSize;
 const band = (lo, hi) => { let t = 0, n = 0; for (let i = Math.floor(lo / hz); i <= Math.ceil(hi / hz) && i < fd.length; i++) { t += fd[i]; n++; } return n ? t / n / 255 : 0; };
 return { level, low: Math.min(1, band(80, 500) * 1.3), high: Math.min(1, band(2000, 7000) * 2.2) };
 }

 function mount(el, opts = {}) {
 if (el.__vsVo) return el.__vsVo;
 if (opts.colors) { el.style.setProperty('--vs-voice-orb-cold', opts.colors[0]); el.style.setProperty('--vs-voice-orb-warm', opts.colors[1]); }
 if (opts.reactivity != null) el.style.setProperty('--vs-voice-orb-reactivity', opts.reactivity);
 const orb = el.querySelector('.vs-voice-orb-orb');
 const canvas = el.querySelector('.vs-voice-orb-canvas');
 const mic = el.querySelector('.vs-voice-orb-mic');
 const status = el.querySelector('.vs-voice-orb-status');
 const demo = el.hasAttribute('data-demo');
 let state = 'idle', errMsg = '', manual = null, manualAt = 0, destroyed = false;
 let actx = null, micA = null, outA = null, stream = null, fake = null;
 const S = { amp: sp(.05, 240, 20), low: sp(0, 200, 22), high: sp(0, 320, 26), wob: sp(0, 120, 11),
 state: sp(.5, 60, 14), press: sp(0, 600, 26), lx: sp(0, 40, 12), ly: sp(0, 40, 12) };
 const col = { a: [.23, .65, 1], b: [1, .69, .44], ta: null, tb: null };
 let react = 1, frame = 0, T = 0, WT = 0, last = 0, raf = 0, visible = true;

 const readVars = () => {
 const cs = getComputedStyle(el);
 col.ta = rgb(cs.getPropertyValue('--vs-voice-orb-cold')) || col.ta || col.a;
 col.tb = rgb(cs.getPropertyValue('--vs-voice-orb-warm')) || col.tb || col.b;
 const rv = parseFloat(cs.getPropertyValue('--vs-voice-orb-reactivity')); react = isNaN(rv) ? 1 : rv;
 };
 readVars(); col.a = col.ta.slice(); col.b = col.tb.slice();

 // ---- WebGL
 let gl = null, prog = null, U = {};
 const setupGL = () => {
 const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s)); return s; };
 prog = gl.createProgram();
 gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
 gl.bindAttribLocation(prog, 0, 'p'); gl.linkProgram(prog); gl.useProgram(prog);
 const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
 gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
 gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
 U = {}; for (const n of ['uRes', 'uT', 'uWT', 'uAmp', 'uLow', 'uHigh', 'uWob', 'uState', 'uPress', 'uA', 'uB', 'uLight']) U[n] = gl.getUniformLocation(prog, n);
 gl.clearColor(0, 0, 0, 0);
 };
 try {
 gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false });
 if (gl) setupGL();
 } catch (e) { gl = null; }
 if (!gl) el.classList.add('is-fallback');
 canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); prog = null; });
 canvas.addEventListener('webglcontextrestored', () => { try { setupGL(); resize(); wake(); } catch (e) { el.classList.add('is-fallback'); } });

 const resize = () => {
 if (!gl) return;
 const dpr = Math.min(devicePixelRatio || 1, 2), w = canvas.clientWidth, h = canvas.clientHeight;
 const W = Math.max(1, Math.round(w * dpr)), H = Math.max(1, Math.round(h * dpr));
 if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
 };
 const ro = new ResizeObserver(() => { resize(); wake(); }); ro.observe(canvas);

 // ---- status + state
 const LABEL = { idle: 'Ready', listening: 'Listening', speaking: 'Speaking' };
 const say = () => {
 let txt;
 if (state === 'idle') txt = errMsg || (el.hasAttribute('data-hotkey') ? 'Ready \u00b7 space to talk' : 'Ready');
 else txt = (errMsg && state === 'listening' ? errMsg : LABEL[state]) + (fake ? ' \u00b7 demo signal' : '');
 if (status && status.textContent !== txt) status.textContent = txt;
 };
 const emit = (n, d) => el.dispatchEvent(new CustomEvent('vs-voice-orb:' + n, { bubbles: true, detail: d }));
 function setState(s) {
 if (!LABEL[s]) return api;
 const prev = state; state = s; el.dataset.state = s;
 if (s !== 'listening') stopMic();
 if (s === 'idle') { fake = null; }
 if (s === 'listening') fake = synth(); // mock only: a speech-like signal stands in for the mic
 if (s === 'speaking') { fake = !outA && demo ? synth() : null; errMsg = ''; el.classList.remove('is-error'); }
 if (mic) {
 mic.setAttribute('aria-pressed', String(s === 'listening'));
 mic.setAttribute('aria-label', s === 'listening' ? 'Stop listening' : s === 'speaking' ? 'Stop speaking' : 'Start listening');
 }
 S.state.g = s === 'listening' ? 0 : s === 'speaking' ? 1 : .5;
 say(); wake();
 if (prev !== s) emit('state', { state: s });
 return api;
 }
 function stopMic() {
 if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
 if (micA && micA.src) { try { micA.src.disconnect(); } catch (_) {} micA.src = null; }
 }
 const busy = b => { b ? el.setAttribute('aria-busy', 'true') : el.removeAttribute('aria-busy'); };
 async function listen() {
 errMsg = ''; el.classList.remove('is-error');
 if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return micFail('No microphone');
 busy(true); say();
 try {
 const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
 if (destroyed) { s.getTracks().forEach(t => t.stop()); return; }
 connect(s); fake = null; setState('listening'); emit('mic', { stream: s });
 } catch (e) {
 micFail(e && e.name === 'NotAllowedError' ? 'Mic blocked' : 'No microphone', e);
 } finally { busy(false); }
 }
 function micFail(msg, error) {
 errMsg = msg; el.classList.add('is-error'); emit('error', { message: msg, error });
 if (demo) { fake = synth(); setState('listening'); } else { setState('idle'); }
 say();
 }
 function toggle() {
 if (el.getAttribute('aria-busy') === 'true') return;
 if (state === 'idle') listen();
 else { if (state === 'speaking') emit('interrupt', {}); setState('idle'); }
 }

 function connect(x) {
 if (typeof MediaStream !== 'undefined' && x instanceof MediaStream) {
 const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return api;
 actx = actx || new AC(); if (actx.state === 'suspended') actx.resume();
 stopMic(); stream = x;
 micA = micA || makeAnalyser(actx);
 micA.src = actx.createMediaStreamSource(x); micA.src.connect(micA.a);
 } else if (x && x.context && typeof x.connect === 'function') {
 if (!outA || outA.a.context !== x.context) outA = makeAnalyser(x.context);
 if (outA.src) try { outA.src.disconnect(outA.a); } catch (_) {}
 outA.src = x; x.connect(outA.a);
 if (state === 'speaking') fake = null;
 }
 say(); wake(); return api;
 }

 // ---- input
 if (mic) mic.addEventListener('click', toggle);
 if (orb) {
 orb.addEventListener('pointerdown', e => { if (e.button > 0) return; S.press.g = 1; wake(); });
 const up = () => { S.press.g = 0; wake(); };
 orb.addEventListener('pointerup', e => { up(); });
 orb.addEventListener('pointerleave', up); orb.addEventListener('pointercancel', up);
 }
 const onMove = e => {
 const b = el.getBoundingClientRect(); if (!b.width) return;
 const ob = orb.getBoundingClientRect();
 S.lx.g = Math.max(-1, Math.min(1, (e.clientX - (ob.left + ob.width / 2)) / (ob.width * .8)));
 S.ly.g = Math.max(-1, Math.min(1, -(e.clientY - (ob.top + ob.height / 2)) / (ob.height * .8)));
 wake();
 };
 el.addEventListener('pointermove', onMove);
 el.addEventListener('pointerleave', () => { S.lx.g = 0; S.ly.g = 0; });
 const onKey = e => {
 if (e.code !== 'Space' || e.repeat || !el.hasAttribute('data-hotkey')) return;
 const t = e.target; if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(t.tagName))) return;
 e.preventDefault(); toggle();
 };
 document.addEventListener('keydown', onKey);

 // ---- loop (paused off-screen and in hidden tabs)
 const io = new IntersectionObserver(es => { visible = es[0].isIntersecting; wake(); }); io.observe(el);
 const onVis = () => wake(); document.addEventListener('visibilitychange', onVis);
 function wake() { if (!raf && !destroyed && visible && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(tick); } }
 function tick(now) {
 raf = 0; if (destroyed || !visible || document.hidden) return;
 const dt = Math.min(.05, (now - last) / 1000 || .016); last = now; frame++;
 if (frame % 20 === 1) readVars();
 const rm = reduce.matches;
 // input level
 let L = { level: 0, low: 0, high: 0 };
 const t = now / 1000;
 if (manual && now - manualAt < 600) L = manual;
 else if (state === 'listening' && micA && micA.src) L = readAnalyser(micA);
 else if (state === 'speaking' && outA && outA.src) L = readAnalyser(outA);
 else if (state !== 'idle' && fake) L = fake(t);
 const breathe = state === 'idle' ? .05 + .045 * (.5 + .5 * Math.sin(t * 1.3)) : .08;
 const k = Math.max(0, react) * (rm ? .35 : 1);
 S.amp.g = Math.min(1.25, breathe + L.level * k * .95);
 S.low.g = Math.min(1.2, L.low * k); S.high.g = Math.min(1.2, L.high * k);
 S.wob.g = Math.min(1.3, S.amp.x * .9 + Math.min(.6, Math.abs(S.amp.v) * .06));
 const n = Math.max(1, Math.round(dt * 240)), hh = dt / n;
 for (const key in S) for (let i = 0; i < n; i++) step(S[key], hh);
 for (const key of ['a', 'b']) for (let i = 0; i < 3; i++) col[key][i] += (col['t' + key][i] - col[key][i]) * Math.min(1, dt * 6);
 // flow speed rises with energy; integrated, so changes never jump
 T += dt * (rm ? .03 : (.09 + S.amp.x * .55 + S.high.x * .2));
 WT += dt * (rm ? .05 : (.35 + S.amp.x * 1.8));
 el.style.setProperty('--vs-voice-orb-lvl', Math.max(0, Math.min(1, (S.amp.x - .06) * 1.25)).toFixed(3));
 if (gl && prog && !gl.isContextLost()) {
 gl.viewport(0, 0, canvas.width, canvas.height); gl.clear(gl.COLOR_BUFFER_BIT);
 gl.uniform2f(U.uRes, canvas.width, canvas.height);
 gl.uniform1f(U.uT, T); gl.uniform1f(U.uWT, WT);
 gl.uniform1f(U.uAmp, S.amp.x); gl.uniform1f(U.uLow, S.low.x); gl.uniform1f(U.uHigh, S.high.x);
 gl.uniform1f(U.uWob, rm ? S.wob.x * .3 : S.wob.x); gl.uniform1f(U.uState, S.state.x); gl.uniform1f(U.uPress, S.press.x);
 gl.uniform3fv(U.uA, col.a); gl.uniform3fv(U.uB, col.b); gl.uniform2f(U.uLight, S.lx.x, S.ly.x);
 gl.drawArrays(gl.TRIANGLES, 0, 3);
 }
 // reduced motion + idle + settled: stop drawing until something changes
 const still = rm && state === 'idle' && Object.values(S).every(s => Math.abs(s.v) < .001 && Math.abs(s.x - s.g) < .01);
 if (!still) raf = requestAnimationFrame(tick);
 }

 const api = {
 setState, connect,
 setLevel(v, bands) { const l = Math.max(0, Math.min(1, +v || 0)); manual = { level: l, low: bands && bands.low != null ? bands.low : l * .8, high: bands && bands.high != null ? bands.high : l * .4 }; manualAt = performance.now(); wake(); return api; },
 listen, toggle,
 get state() { return state; },
 get level() { return S.amp.x; },
 destroy() {
 destroyed = true; cancelAnimationFrame(raf); raf = 0; stopMic(); io.disconnect(); ro.disconnect();
 document.removeEventListener('keydown', onKey); document.removeEventListener('visibilitychange', onVis);
 if (mic) mic.removeEventListener('click', toggle);
 if (actx) actx.close().catch(() => {});
 const lose = gl && gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
 delete el.__vsVo;
 },
 };
 el.__vsVo = api;
 resize(); setState('idle'); wake();
 return api;
 }

export const mountOrb = mount;
