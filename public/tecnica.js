/* Entreno — Corrección de técnica con IA (MediaPipe Pose, todo en el dispositivo) */
(function () {
'use strict';
const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task';
const $ = (s, el = document) => el.querySelector(s);
const SIDES = { L: { sh: 11, el: 13, wr: 15, hip: 23, kn: 25, an: 27 }, R: { sh: 12, el: 14, wr: 16, hip: 24, kn: 26, an: 28 } };
const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], [27, 31], [28, 32], [27, 29], [28, 30], [0, 11], [0, 12]];
const PROFILE_TXT = { squat: 'Sentadilla / prensa', hinge: 'Bisagra de cadera', hpress: 'Press horizontal', vpress: 'Press vertical', pull: 'Tirón', curl: 'Curl', ext: 'Extensión de tríceps', lateral: 'Elevación lateral', generic: 'Movimiento general' };
let landmarker = null, loading = null, selEx = null, session = null;

/* ---------- Modelo ---------- */
async function getLandmarker(status) {
  if (landmarker) return landmarker;
  if (loading) return loading;
  loading = (async () => {
    status('Cargando el modelo de IA (solo la primera vez)…');
    const { FilesetResolver, PoseLandmarker } = await import(MP + '/vision_bundle.mjs');
    const fs = await FilesetResolver.forVisionTasks(MP + '/wasm');
    const opts = d => ({ baseOptions: { modelAssetPath: MODEL, delegate: d }, runningMode: 'VIDEO', numPoses: 1, minPoseDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
    try { landmarker = await PoseLandmarker.createFromOptions(fs, opts('GPU')); }
    catch (e) { console.warn('GPU no disponible, uso CPU', e); landmarker = await PoseLandmarker.createFromOptions(fs, opts('CPU')); }
    return landmarker;
  })();
  try { return await loading; } catch (e) { loading = null; throw e; }
}

/* ---------- Dibujo ---------- */
function drawPose(ctx, lm, W, H, hl) {
  ctx.clearRect(0, 0, W, H);
  if (!lm) return;
  const lw = Math.max(2, W / 200);
  ctx.lineWidth = lw; ctx.strokeStyle = 'rgba(47,140,255,.9)';
  BONES.forEach(([a, b]) => { if (lm[a][2] > .3 && lm[b][2] > .3) { ctx.beginPath(); ctx.moveTo(lm[a][0] * W, lm[a][1] * H); ctx.lineTo(lm[b][0] * W, lm[b][1] * H); ctx.stroke(); } });
  lm.forEach((p, i) => { if (i > 10 && p[2] > .3) { ctx.fillStyle = hl && hl.includes(i) ? '#f5a623' : '#fff'; ctx.beginPath(); ctx.arc(p[0] * W, p[1] * H, lw * 1.6, 0, 7); ctx.fill(); } });
}
function drawAngles(ctx, lm, W, H, side, keys) {
  if (!lm) return;
  const S = SIDES[side]; ctx.font = `bold ${Math.max(14, W / 30)}px sans-serif`; ctx.fillStyle = '#f5a623';
  const P = i => ({ x: lm[i][0] * W, y: lm[i][1] * H });
  const tri = { knee: [S.hip, S.kn, S.an], hip: [S.sh, S.hip, S.kn], elbow: [S.sh, S.el, S.wr], shAbd: [S.hip, S.sh, S.el] };
  keys.forEach(k => { const t = tri[k]; if (!t) return; const a = ang(P(t[0]), P(t[1]), P(t[2])); const b = P(t[1]); ctx.fillText(Math.round(a) + '°', b.x + 10, b.y - 10); });
}

/* ---------- Geometría ---------- */
function ang(a, b, c) {
  const v1x = a.x - b.x, v1y = a.y - b.y, v2x = c.x - b.x, v2y = c.y - b.y;
  const d = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y); if (!d) return NaN;
  return Math.acos(Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / d))) * 180 / Math.PI;
}
function smooth(arr, k = 5) {
  const h = Math.floor(k / 2);
  return arr.map((_, i) => { let s = 0, n = 0; for (let j = i - h; j <= i + h; j++) if (j >= 0 && j < arr.length && !isNaN(arr[j])) { s += arr[j]; n++; } return n ? s / n : NaN; });
}
const mean = a => a.reduce((s, x) => s + x, 0) / (a.length || 1);
const sd = a => { const m = mean(a); return Math.sqrt(mean(a.map(x => (x - m) ** 2))); };
const r1 = x => Math.round(x * 10) / 10;

/* ---------- Análisis ---------- */
function analyze(frames, W, H, ex) {
  const profile = ex.profile || 'generic', name = ex.name.toLowerCase();
  const F = frames.filter(f => f.lm);
  if (F.length < 15) return { error: 'No se ha detectado bien tu cuerpo en el vídeo. Prueba con más luz y con el cuerpo entero en el plano.' };
  const vis = s => F.reduce((a, f) => a + Object.values(SIDES[s]).reduce((b, i) => b + f.lm[i][2], 0), 0);
  const side = vis('L') >= vis('R') ? 'L' : 'R', S = SIDES[side];
  const P = (f, i) => ({ x: f.lm[i][0] * W, y: f.lm[i][1] * H });
  const t = F.map(f => f.t);
  const raw = {
    knee: F.map(f => ang(P(f, S.hip), P(f, S.kn), P(f, S.an))),
    hip: F.map(f => ang(P(f, S.sh), P(f, S.hip), P(f, S.kn))),
    elbow: F.map(f => ang(P(f, S.sh), P(f, S.el), P(f, S.wr))),
    shAbd: F.map(f => ang(P(f, S.hip), P(f, S.sh), P(f, S.el))),
    trunk: F.map(f => { const a = P(f, S.hip), b = P(f, S.sh); return Math.atan2(Math.abs(b.x - a.x), a.y - b.y) * 180 / Math.PI; })
  };
  const A = {}; Object.keys(raw).forEach(k => A[k] = smooth(raw[k]));
  const torso = mean(F.map(f => Math.hypot((f.lm[11][0] + f.lm[12][0]) / 2 * W - (f.lm[23][0] + f.lm[24][0]) / 2 * W, (f.lm[11][1] + f.lm[12][1]) / 2 * H - (f.lm[23][1] + f.lm[24][1]) / 2 * H))) || 1;
  const shW = mean(F.map(f => Math.abs(f.lm[11][0] - f.lm[12][0]) * W));
  const frontal = shW / torso > 0.55;
  const pk = { squat: 'knee', hinge: 'hip', hpress: 'elbow', vpress: 'elbow', pull: 'elbow', curl: 'elbow', ext: 'elbow', lateral: 'shAbd' }[profile];
  let key = pk, invert = profile === 'lateral' || profile === 'ext';
  if (!key) { key = ['knee', 'hip', 'elbow', 'shAbd'].reduce((b, k) => { const v = A[k].filter(x => !isNaN(x)), r = Math.max(...v) - Math.min(...v); return r > b.r ? { k, r } : b; }, { k: 'elbow', r: -1 }).k; invert = false; }
  const sig = A[key].map(v => invert ? -v : v);
  const valid = sig.filter(x => !isNaN(x)), mn = Math.min(...valid), mx = Math.max(...valid), R = mx - mn;
  const series = A[key].map((y, i) => ({ x: t[i], y })).filter(p => !isNaN(p.y));
  const base = { side, key, invert, frontal, profile, series: downsample(series, 220) };
  if (!(R > 25)) return Object.assign(base, { error: 'No se han detectado repeticiones claras (el recorrido del ángulo principal es muy pequeño). Graba de lado y con todo el cuerpo visible.' });
  // detección de repeticiones (histéresis 25 % / 75 %)
  const hi = mn + .75 * R, lo = mn + .25 * R, cyc = [];
  let st = 'seek', topIdx = -1, botIdx = -1, hiCross = -1;
  for (let i = 0; i < sig.length; i++) {
    const s = sig[i]; if (isNaN(s)) continue;
    if (st === 'seek') { if (s >= hi) { st = 'top'; topIdx = i; } }
    else if (st === 'top') { if (s >= sig[topIdx]) topIdx = i; if (s <= lo) { st = 'bot'; botIdx = i; } }
    else if (st === 'bot') { if (s < sig[botIdx]) botIdx = i; if (s >= hi) { cyc.push({ start: topIdx, bottom: botIdx, hiCross: i }); st = 'top'; topIdx = i; } }
  }
  if (!cyc.length) return Object.assign(base, { error: 'No se ha completado ninguna repetición en el vídeo.' });
  cyc.forEach((c, n) => { const lim = n + 1 < cyc.length ? cyc[n + 1].bottom : sig.length - 1; let e = c.hiCross; for (let i = c.hiCross; i <= lim; i++) if (!isNaN(sig[i]) && sig[i] > sig[e]) e = i; c.end = e; });
  const real = i => A[key][i];
  const win = (k, c) => A[k].slice(c.start, c.end + 1).filter(x => !isNaN(x));
  const reps = cyc.map((c, n) => {
    const r = { n: n + 1, start: t[c.start], end: t[c.end], ecc: t[c.bottom] - t[c.start], con: t[c.end] - t[c.bottom] };
    const a = real(c.start), b = real(c.bottom);
    r.top = Math.max(a, real(c.end)); r.bottom = b; if (invert) { r.top = b; r.bottom = Math.min(a, real(c.end)); }
    r.min = Math.min(...win(key, c)); r.max = Math.max(...win(key, c));
    const tr = win('trunk', c); r.trunkMax = Math.max(...tr); r.trunkRange = Math.max(...tr) - Math.min(...tr);
    const sa = win('shAbd', c); r.shRange = sa.length ? Math.max(...sa) - Math.min(...sa) : 0; r.shMax = sa.length ? Math.max(...sa) : 0;
    r.kneeMin = Math.min(...win('knee', c)); r.hipMax = Math.max(...win('hip', c));
    const f = F[c.bottom];
    if (frontal && f) { const kd = Math.abs(f.lm[25][0] - f.lm[26][0]), ad = Math.abs(f.lm[27][0] - f.lm[28][0]); r.valgus = ad > 0 ? kd / ad : 1; }
    // la cadera se dispara: primer 40 % de la subida
    const cEnd = c.bottom + Math.max(1, Math.round((c.end - c.bottom) * .4));
    r.dKnee = (A.knee[cEnd] || 0) - (A.knee[c.bottom] || 0); r.dTrunk = (A.trunk[c.bottom] || 0) - (A.trunk[cEnd] || 0);
    let far = 0; for (let i = c.start; i <= c.end; i++) { const g = F[i]; if (!g) continue; far = Math.max(far, Math.abs(g.lm[S.wr][0] - g.lm[S.an][0]) * W / torso); } r.barFar = far;
    return r;
  });
  // reglas
  const issues = [], tips = [];
  const add = (sev, title, detail, rs, tip) => { issues.push({ sev, title, detail, reps: rs || [] }); if (tip) tips.push(tip); };
  const which = f => reps.filter(f).map(r => r.n);
  const list = a => a.length === reps.length ? 'todas las reps' : (a.length > 1 ? 'reps ' : 'rep ') + a.join(', ');
  const seated = /piernas|hack|prensa|máquina|maquina/.test(name);
  if (profile === 'squat') {
    const vs = which(r => r.kneeMin > 120), s = which(r => r.kneeMin > 100 && r.kneeMin <= 120);
    if (vs.length) add('major', 'Muy poco recorrido', `La rodilla no baja de 120° en ${list(vs)}.`, vs, 'Baja más: busca al menos 90° de rodilla (muslo paralelo). Si no puedes, quita peso.');
    else if (s.length) add('minor', 'Te quedas algo corto', `La rodilla se queda entre 100° y 120° en ${list(s)}.`, s, 'Intenta bajar un poco más, hasta ~90° de rodilla.');
    if (!seated) { const l = which(r => r.trunkMax > 50); if (l.length) add('minor', 'Tronco muy inclinado', `El tronco pasa de 50° respecto a la vertical en ${list(l)}.`, l, 'Saca pecho y mantén el tronco más vertical; mira al frente.'); }
    if (frontal) { const v = which(r => r.valgus < .8); if (v.length) add('major', 'Rodillas hacia dentro', `Las rodillas se juntan más que los tobillos al bajar en ${list(v)}.`, v, 'Empuja las rodillas hacia fuera, en la línea de las puntas de los pies.'); }
  }
  if (profile === 'hinge') {
    const thrust = /thrust/.test(name);
    const lk = which(r => r.hipMax < 165); if (lk.length) add('minor', 'No bloqueas la cadera', `Arriba la cadera no llega a extenderse del todo en ${list(lk)}.`, lk, 'Al final de cada rep aprieta glúteos y termina con la cadera totalmente extendida.');
    if (!thrust) {
      const sh = which(r => r.dKnee > 15 && r.dTrunk < r.dKnee * .3); if (sh.length) add('major', 'La cadera se dispara', `Al empezar a subir, las piernas se estiran antes de que suba el pecho en ${list(sh)}.`, sh, 'Sube pecho y cadera a la vez; empuja el suelo con las piernas manteniendo la espalda fija.');
      const bf = which(r => r.barFar > .45); if (bf.length) add('minor', 'Barra lejos del cuerpo', `Las manos se separan de la vertical del pie en ${list(bf)}.`, bf, 'Mantén la barra pegada a las piernas durante todo el recorrido (activa dorsales).');
    }
  }
  if (profile === 'hpress' || profile === 'vpress') {
    const sh = which(r => r.min > 95); if (sh.length) add('minor', 'Recorrido corto abajo', `El codo no baja de ~90° en ${list(sh)}.`, sh, 'Baja hasta que el codo quede a 90° o un poco más.');
    const lk = which(r => r.max < 155); if (lk.length) add('minor', 'No extiendes del todo', `Arriba el codo se queda por debajo de 155° en ${list(lk)}.`, lk, 'Termina cada repetición con los brazos casi estirados.');
    if (profile === 'vpress' && !/sentado|máquina/.test(name)) { const l = which(r => r.trunkMax > 20); if (l.length) add('minor', 'Arqueas la espalda', `El tronco se inclina hacia atrás más de 20° en ${list(l)}.`, l, 'Aprieta abdomen y glúteos para no arquear la zona lumbar.'); }
    if (profile === 'hpress') tips.push('Con la cámara de lado no se ve si abres demasiado los codos: mantenlos a unos 45° del cuerpo.');
  }
  if (profile === 'pull') {
    const c = which(r => r.min > 80); if (c.length) add('minor', 'No completas el tirón', `El codo no se flexiona por debajo de 80° en ${list(c)}.`, c, 'Tira hasta llevar los codos atrás del todo y aprieta la espalda 1 s.');
    const e = which(r => r.max < 150); if (e.length) add('minor', 'No estiras del todo', `El brazo no se estira por encima de 150° en ${list(e)}.`, e, 'Deja que los brazos se estiren completamente en cada rep.');
    const s = which(r => r.trunkRange > 15); if (s.length) add('major', 'Balanceas el tronco', `El tronco se mueve más de 15° en ${list(s)}.`, s, 'Deja el tronco quieto y tira solo con la espalda; si no puedes, baja el peso.');
  }
  if (profile === 'curl') {
    const c = which(r => r.min > 60); if (c.length) add('minor', 'No subes del todo', `El codo no se flexiona por debajo de 60° en ${list(c)}.`, c, 'Sube hasta contraer el bíceps del todo.');
    const e = which(r => r.max < 150); if (e.length) add('minor', 'No bajas del todo', `El brazo no se estira por encima de 150° en ${list(e)}.`, e, 'Baja hasta estirar el brazo antes de la siguiente rep.');
    const s = which(r => r.shRange > 20); if (s.length) add('major', 'El codo se adelanta', `El brazo se mueve más de 20° respecto al tronco en ${list(s)}.`, s, 'Deja el codo fijo pegado al cuerpo; solo se mueve el antebrazo.');
    const b = which(r => r.trunkRange > 10); if (b.length) add('major', 'Balanceo del cuerpo', `El tronco se mueve más de 10° en ${list(b)}.`, b, 'No uses impulso: tronco quieto y baja el peso si hace falta.');
  }
  if (profile === 'ext') {
    const e = which(r => r.max < 155); if (e.length) add('minor', 'No extiendes del todo', `El codo no pasa de 155° en ${list(e)}.`, e, 'Extiende el brazo por completo abajo y aprieta el tríceps.');
    const s = which(r => r.shRange > 20); if (s.length) add('major', 'Mueves los codos', `El brazo se mueve más de 20° respecto al tronco en ${list(s)}.`, s, 'Codos pegados y quietos; solo se mueve el antebrazo.');
  }
  if (profile === 'lateral') {
    const hi2 = which(r => r.shMax > 110); if (hi2.length) add('minor', 'Subes demasiado', `El brazo pasa de 110° en ${list(hi2)}.`, hi2, 'Sube solo hasta la altura del hombro (~90°) para no cargar el trapecio.');
    const lo2 = which(r => r.shMax < 70); if (lo2.length) add('minor', 'Subes poco', `El brazo no llega a 70° en ${list(lo2)}.`, lo2, 'Sube hasta que el brazo quede paralelo al suelo.');
    const b = which(r => r.trunkRange > 10); if (b.length) add('major', 'Balanceo del cuerpo', `El tronco se mueve más de 10° en ${list(b)}.`, b, 'Tronco quieto, sin impulso; baja el peso si hace falta.');
  }
  // reglas generales
  const fast = which(r => r.ecc < .8); if (fast.length) add('minor', 'Bajas muy rápido', `La fase de bajada dura menos de 0,8 s en ${list(fast)}.`, fast, 'Controla la bajada: 2-3 segundos.');
  const bots = reps.map(r => invert ? r.max : r.min);
  if (reps.length >= 3 && sd(bots) > 10) add('minor', 'Recorrido irregular', `El recorrido cambia bastante entre repeticiones (±${Math.round(sd(bots))}°).`, [], 'Intenta que todas las repeticiones tengan el mismo recorrido.');
  if (reps.length >= 3 && reps[reps.length - 1].con > 1.6 * reps[0].con) add('info', 'La velocidad cae al final', `La última subida tarda ${r1(reps[reps.length - 1].con)} s frente a ${r1(reps[0].con)} s de la primera: estás cerca del fallo.`, [reps.length], null);
  const major = issues.filter(i => i.sev === 'major').length, minor = issues.filter(i => i.sev === 'minor').length;
  const score = Math.max(1, r1(10 - 1.5 * major - .75 * minor));
  if (!major && !minor) issues.unshift({ sev: 'good', title: 'Buena técnica', detail: 'No se han detectado errores claros en las repeticiones. ¡Sigue así!', reps: [] });
  const metrics = reps.map(r => ({ n: r.n, min: Math.round(r.min), max: Math.round(r.max), ecc: r1(r.ecc), con: r1(r.con), trunk: Math.round(r.trunkRange) }));
  return Object.assign(base, { score, reps: reps.length, issues, tips: [...new Set(tips)], metrics, marks: reps.map(r => r.start), frames: F.length });
}
function downsample(a, n) { if (a.length <= n) return a; const s = a.length / n; return Array.from({ length: n }, (_, i) => a[Math.floor(i * s)]); }

/* ---------- Vistas ---------- */
function leave() {
  if (!session) return;
  session.cancel = true;
  try { session.video.pause(); } catch (e) {}
  if (session.url) URL.revokeObjectURL(session.url);
  session = null;
}
function render(view, params) {
  const App = window.App;
  if (params.id) return renderSaved(view, params.id);
  if (params.ex) selEx = params.ex;
  if (selEx && !App.exById(selEx)) selEx = null;
  const ex = selEx && App.exById(selEx);
  const list = App.db.analyses.slice().sort((a, b) => b.date - a.date);
  const evo = ex ? App.db.analyses.filter(a => a.exId === ex.id).sort((a, b) => a.date - b.date) : [];
  view.innerHTML = `<div class="card"><h2>Corrige tu técnica</h2>
    <div class="sm mut" style="margin-bottom:10px">Sube el vídeo de una serie y la IA analiza tus repeticiones y te dice qué corregir.</div>
    <div class="it row" data-t="pick" style="cursor:pointer;background:var(--card2);border-radius:10px;padding:10px"><div class="av"><i class="ic ic-dumbbell"></i></div><div class="sp"><div class="b">${ex ? App.esc(ex.name) : 'Elegir ejercicio'}</div><div class="sm mut">${ex ? PROFILE_TXT[ex.profile || 'generic'] : 'Toca para seleccionar'}</div></div><span class="mut">›</span></div>
    <div class="sm" style="margin:12px 0 4px"><b>Cómo grabar</b></div>
    <div class="sm mut"><i class="ic ic-angle"></i> De lado o en diagonal (45°) · <i class="ic ic-body"></i> Cuerpo entero en el plano · <i class="ic ic-phone"></i> Móvil fijo (apóyalo o usa trípode) · <i class="ic ic-bulb"></i> Buena luz · <i class="ic ic-scissors"></i> Solo la serie, sin tiempo muerto</div>
    <div class="grid2" style="margin-top:12px"><label class="btn btn-p" style="text-align:center"><i class="ic ic-video"></i> Grabar<input type="file" accept="video/*" capture="environment" data-t="file" hidden></label>
    <label class="btn" style="text-align:center"><i class="ic ic-folder"></i> Subir vídeo<input type="file" accept="video/*" data-t="file" hidden></label></div>
    <div class="xs mut" style="margin-top:8px"><i class="ic ic-lock"></i> El vídeo se analiza en tu móvil y no se sube a ningún sitio.</div></div>
    <div id="tecWork"></div>
    ${evo.length > 1 ? `<div class="card"><h3>Evolución de la nota · ${App.esc(ex.name)}</h3>${App.lineChart(evo.map(a => ({ x: a.date, y: a.score })), { min: 0, max: 10, color: '#2ecc71' })}</div>` : ''}
    <h2>Análisis anteriores</h2>
    <div class="card list">${list.length ? list.map(a => `<div class="it" data-t="open" data-id="${a.id}">${a.thumb ? `<img src="${a.thumb}" style="width:56px;height:56px;object-fit:cover;border-radius:8px">` : '<div class="av"><i class="ic ic-video"></i></div>'}
      <div class="sp"><div class="b sm">${App.esc(App.exName(a.exId))}</div><div class="xs mut">${App.fdt(a.date)} · ${a.reps} reps</div></div><div class="b" style="font-size:20px;color:${col(a.score)}">${a.score}</div></div>`).join('') : '<div class="empty sm">Todavía no has analizado ningún vídeo</div>'}</div>`;
  view.onclick = e => {
    const x = e.target.closest('[data-t]'); if (!x) return;
    if (x.dataset.t === 'pick') App.openPicker(id => { selEx = id; render(view, {}); });
    if (x.dataset.t === 'open') App.go('#/tecnica/' + x.dataset.id);
  };
  view.querySelectorAll('[data-t=file]').forEach(inp => inp.addEventListener('change', () => {
    const f = inp.files[0]; inp.value = '';
    if (!f) return;
    if (!selEx) { App.toast('Primero elige el ejercicio'); return App.openPicker(id => { selEx = id; render(view, {}); }); }
    process(f, App.exById(selEx), $('#tecWork', view));
  }));
}
const col = s => s >= 8 ? '#2ecc71' : s >= 6 ? '#f5a623' : '#ff5a5f';

async function process(file, ex, box) {
  const App = window.App;
  leave();
  const url = URL.createObjectURL(file);
  box.innerHTML = `<div class="card"><h3>Analizando · ${App.esc(ex.name)}</h3><div class="vwrap"><video playsinline muted preload="auto"></video><canvas></canvas></div>
    <div class="prog"><div></div></div><div class="sm mut" id="tst">Preparando…</div><button class="btn btn-s" data-c="1" style="margin-top:8px">Cancelar</button></div>`;
  box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const video = $('video', box), canvas = $('canvas', box), ctx = canvas.getContext('2d'), bar = $('.prog div', box), st = $('#tst', box);
  const status = m => { if (st) st.textContent = m; };
  const S = session = { video, url, cancel: false };
  $('[data-c]', box).onclick = () => { leave(); box.innerHTML = ''; };
  video.src = url;
  try {
    await new Promise((res, rej) => { video.onloadedmetadata = res; video.onerror = () => rej(new Error('No se puede leer este vídeo')); });
    const W = video.videoWidth, H = video.videoHeight; canvas.width = W; canvas.height = H;
    const lmk = await getLandmarker(status);
    if (S.cancel) return;
    status('Detectando tu cuerpo frame a frame…');
    const frames = []; let lastT = -1, thumb = null; const dura = video.duration || 1;
    const handle = () => {
      if (S.cancel) return;
      const t = video.currentTime;
      if (t !== lastT) {
        lastT = t;
        let lm = null;
        try { const r = lmk.detectForVideo(video, performance.now()); if (r.landmarks && r.landmarks[0]) lm = r.landmarks[0].map(p => [r1k(p.x), r1k(p.y), r1k(p.visibility == null ? 1 : p.visibility)]); } catch (e) { console.warn(e); }
        frames.push({ t, lm }); drawPose(ctx, lm, W, H);
        if (!thumb && lm && t >= dura * .4) thumb = makeThumb(video, lm, W, H);
        bar.style.width = Math.min(100, t / dura * 100) + '%';
      }
      if (!video.ended && !video.paused) schedule();
    };
    const schedule = () => video.requestVideoFrameCallback ? video.requestVideoFrameCallback(handle) : requestAnimationFrame(handle);
    await new Promise((res, rej) => {
      video.onended = res; video.playbackRate = .5;
      video.play().then(schedule).catch(rej);
      video.onpause = () => { if (!video.ended && !S.cancel) video.play().catch(() => {}); };
    });
    if (S.cancel) return;
    video.onpause = null;
    bar.style.width = '100%'; status('Calculando…');
    const res = analyze(frames, W, H, ex);
    if (res.error) { box.innerHTML = `<div class="card"><h3>No se pudo analizar</h3><div class="iss major">${App.esc(res.error)}</div></div>`; leave(); return; }
    const rec = { id: App.uid(), exId: ex.id, date: Date.now(), score: res.score, reps: res.reps, issues: res.issues, tips: res.tips, metrics: res.metrics, series: res.series.map(p => [r1(p.x), Math.round(p.y)]), marks: res.marks.map(r1), key: res.key, side: res.side, thumb: thumb || makeThumb(video, null, W, H) };
    App.db.analyses.push(rec); App.save();
    box.innerHTML = resultHTML(rec, true);
    // vídeo de repaso con esqueleto
    const v2 = $('video', box), c2 = $('canvas', box), x2 = c2.getContext('2d');
    c2.width = W; c2.height = H; v2.src = url;
    const keys = { knee: ['knee'], hip: ['hip', 'knee'], elbow: ['elbow'], shAbd: ['shAbd'] }[res.key] || [];
    const draw = () => {
      if (S.cancel || !document.body.contains(v2)) return;
      const t = v2.currentTime; let best = null, bd = 1e9;
      for (const f of frames) { const d = Math.abs(f.t - t); if (d < bd) { bd = d; best = f; } if (f.t > t + .2) break; }
      drawPose(x2, best && best.lm, W, H); if (best && best.lm) drawAngles(x2, best.lm, W, H, res.side, keys);
      v2.requestVideoFrameCallback ? v2.requestVideoFrameCallback(draw) : requestAnimationFrame(draw);
    };
    v2.addEventListener('seeked', () => { if (v2.paused) { const t = v2.currentTime; const f = frames.reduce((b, f) => Math.abs(f.t - t) < Math.abs(b.t - t) ? f : b, frames[0]); drawPose(x2, f.lm, W, H); if (f.lm) drawAngles(x2, f.lm, W, H, res.side, keys); } });
    v2.addEventListener('loadeddata', () => { v2.currentTime = 0.01; });
    draw();
    bindResult(box, rec);
  } catch (e) {
    console.error(e);
    box.innerHTML = `<div class="card"><h3>Error</h3><div class="iss major">${App.esc(e.message || String(e))}</div><div class="sm mut">Si el modelo no carga, comprueba tu conexión (se descarga la primera vez).</div></div>`;
    leave();
  }
}
const r1k = x => Math.round(x * 1000) / 1000;
function makeThumb(video, lm, W, H) {
  try {
    const c = document.createElement('canvas'), w = 160, h = Math.round(160 * H / W); c.width = w; c.height = h;
    const x = c.getContext('2d'); x.drawImage(video, 0, 0, w, h); if (lm) drawPoseScaled(x, lm, w, h);
    return c.toDataURL('image/jpeg', .6);
  } catch (e) { return null; }
}
function drawPoseScaled(ctx, lm, W, H) { ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(47,140,255,.9)'; BONES.forEach(([a, b]) => { if (lm[a][2] > .3 && lm[b][2] > .3) { ctx.beginPath(); ctx.moveTo(lm[a][0] * W, lm[a][1] * H); ctx.lineTo(lm[b][0] * W, lm[b][1] * H); ctx.stroke(); } }); }

function resultHTML(a, withVideo) {
  const App = window.App;
  const keyTxt = { knee: 'Ángulo de rodilla', hip: 'Ángulo de cadera', elbow: 'Ángulo de codo', shAbd: 'Ángulo del hombro' }[a.key] || 'Ángulo principal';
  return `<div class="card"><div class="row"><div class="sp"><div class="sm mut">${App.fdt(a.date)}</div><h2 style="margin:2px 0">${App.esc(App.exName(a.exId))}</h2><div class="sm">${a.reps} repeticiones detectadas</div></div>
    <div style="text-align:center"><div class="score" style="color:${col(a.score)}">${a.score}</div><div class="xs mut">sobre 10</div></div></div></div>
    ${withVideo ? `<div class="card"><h3>Repaso con esqueleto</h3><div class="vwrap"><video playsinline muted controls></video><canvas></canvas></div></div>` : (a.thumb ? `<div class="card"><img src="${a.thumb}" style="width:100%;border-radius:10px"><div class="xs mut">El vídeo no se guarda; solo el resultado.</div></div>` : '')}
    <div class="card"><h3>Qué hemos visto</h3>${a.issues.map(i => `<div class="iss ${i.sev === 'major' ? 'major' : i.sev === 'good' ? 'good' : ''}"><div class="b">${i.sev === 'major' ? '<i class="ic ic-alert"></i>' : i.sev === 'good' ? '<i class="ic ic-ok"></i>' : i.sev === 'info' ? '<i class="ic ic-info"></i>' : '<i class="ic ic-warn"></i>'} ${App.esc(i.title)}</div><div class="sm">${App.esc(i.detail)}</div></div>`).join('')}</div>
    ${a.tips.length ? `<div class="card"><h3>Para la siguiente serie</h3>${a.tips.map(t => `<div class="sm" style="margin:6px 0"><i class="ic ic-arrow"></i> ${App.esc(t)}</div>`).join('')}</div>` : ''}
    <div class="card"><h3>${keyTxt} durante la serie</h3>${App.lineChart(a.series.map(p => ({ x: p[0], y: p[1] })), { marks: a.marks, xfmt: t => (Math.round(t * 10) / 10) + ' s' })}<div class="xs mut">Las líneas naranjas marcan el inicio de cada repetición.</div></div>
    <div class="card"><h3>Repeticiones</h3><table class="sets"><tr><th>Rep</th><th>Mín°</th><th>Máx°</th><th>Bajada</th><th>Subida</th><th>Tronco°</th></tr>
    ${a.metrics.map(m => `<tr><td>${m.n}</td><td>${m.min}</td><td>${m.max}</td><td>${m.ecc} s</td><td>${m.con} s</td><td>${m.trunk}</td></tr>`).join('')}</table>
    <div class="xs mut" style="margin-top:6px">Tronco° = cuánto se mueve el tronco durante la rep.</div></div>
    <div class="row"><button class="btn sp" data-t="again">Analizar otro vídeo</button><button class="btn btn-d" data-t="del" data-id="${a.id}">Borrar</button></div>
    <div class="xs mut" style="margin-top:10px">El análisis es orientativo: se basa en los ángulos que se ven en el vídeo (2D). Para dudas, consulta a tu entrenador.</div>`;
}
function bindResult(box, a) {
  box.onclick = async e => {
    if (e.target.closest('[data-t=again]')) { e.stopPropagation(); leave(); if (/^#\/tecnica\//.test(location.hash)) window.App.go('#/tecnica'); else window.App.route(); return; }
    const x = e.target.closest('[data-t=del]'); if (x && await window.App.ask('¿Borrar este análisis?')) { window.App.db.analyses = window.App.db.analyses.filter(z => z.id !== a.id); window.App.save(); leave(); window.App.go('#/tecnica'); window.App.route(); } };
}
function renderSaved(view, id) {
  const a = window.App.db.analyses.find(x => x.id === id);
  view.onclick = null;
  if (!a) { view.innerHTML = '<div class="empty">Análisis no encontrado</div>'; return; }
  view.innerHTML = resultHTML(a, false);
  bindResult(view, a);
}

window.Tecnica = { render, leave, analyze };
})();
