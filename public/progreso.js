/* Progreso y motivación: puntos, rachas semanales, logros, resumen semanal, estancamiento, músculos rezagados,
   media semanal del peso y fotos de progreso (guardadas en el servidor, no en el móvil). */
(() => {
'use strict';
const A = window.App, X = A.EXT, { esc, $, on } = A;
const db = () => A.db, DAY = A.DAY, WEEK = 7 * DAY;
const eff = sets => sets.filter(s => s.type !== 'W');

/* ---------- Puntos ---------- */
// 10 por entreno + 1 por serie efectiva + 5 por ejercicio en el que superas tu volumen anterior + 10 por récord
function calcPoints(w) {
  let p = 10 + w.items.reduce((a, i) => a + eff(i.sets).length, 0);
  const before = db().workouts.filter(x => x.id !== w.id && x.start < w.start).sort((a, b) => b.start - a.start);
  w.items.forEach(i => { const prev = before.find(x => x.items.some(j => j.exId === i.exId)); if (!prev) return;
    const pv = A.setsVol(prev.items.filter(j => j.exId === i.exId).flatMap(j => j.sets)); if (A.setsVol(i.sets) > pv) p += 5; });
  return p + 10 * (w.records || 0);
}
const PC = new Map();
const pts = w => { if (w.points != null) return +w.points || 0; if (!PC.has(w.id)) PC.set(w.id, calcPoints(w)); return PC.get(w.id); };
X.onFinish.push(w => { w.points = calcPoints(w); });

/* ---------- Rachas ---------- */
function streak() {
  const weeks = new Set(db().workouts.map(w => A.weekStart(w.start)));
  let cur = A.weekStart(Date.now()), n = 0;
  if (!weeks.has(cur)) cur -= WEEK; // la semana en curso aún puede completarse
  while (weeks.has(cur)) { n++; cur -= WEEK; }
  const L = [...weeks].sort((a, b) => a - b); let best = 0, run = 0, prev = null;
  L.forEach(x => { run = prev != null && Math.round((x - prev) / WEEK) === 1 ? run + 1 : 1; best = Math.max(best, run); prev = x; });
  return { n, best, thisWeek: weeks.has(A.weekStart(Date.now())) };
}

/* ---------- Logros ---------- */
function achievements() {
  const W = db().workouts, vol = W.reduce((a, w) => a + A.wVolume(w), 0), recs = W.reduce((a, w) => a + (w.records || 0), 0), st = streak();
  const perWeek = {}; W.forEach(w => { const k = A.weekStart(w.start); perWeek[k] = (perWeek[k] || 0) + 1; });
  const maxWeek = Math.max(0, ...Object.values(perWeek));
  return [
    ['Primer entreno', 'Completa tu primer entreno', W.length >= 1, 'dumbbell'],
    ['Constante', '10 entrenos', W.length >= 10, 'calendar'],
    ['Veterano', '50 entrenos', W.length >= 50, 'calendar'],
    ['Centenario', '100 entrenos', W.length >= 100, 'trophy'],
    ['Racha de un mes', '4 semanas seguidas entrenando', st.best >= 4, 'timer'],
    ['Imparable', '12 semanas seguidas entrenando', st.best >= 12, 'timer'],
    ['Semana completa', '4 entrenos en una misma semana', maxWeek >= 4, 'check'],
    ['Primer récord', 'Bate una marca personal', recs >= 1, 'trophy'],
    ['Cazarrécords', '25 récords batidos', recs >= 25, 'trophy'],
    ['10 toneladas', '10.000 kg de volumen total', vol >= 10000, 'chart'],
    ['100 toneladas', '100.000 kg de volumen total', vol >= 100000, 'chart'],
    ['Madrugador', 'Entrena antes de las 8:00', W.some(w => new Date(w.start).getHours() < 8), 'timer'],
    ['Maratón', 'Un entreno de más de 90 minutos', W.some(w => w.end - w.start > 90 * 6e4), 'timer'],
    ['Ojo clínico', 'Analiza tu técnica con la IA', db().analyses.length >= 1, 'video'],
    ['Seguimiento', 'Registra 5 medidas corporales', db().measures.length >= 5, 'ruler']
  ].map(([t, d, ok, ic]) => ({ t, d, ok, ic }));
}

/* ---------- Resumen semanal, estancamiento y rezagados ---------- */
function weekStats(from) {
  const L = db().workouts.filter(w => w.start >= from && w.start < from + WEEK);
  return { n: L.length, vol: L.reduce((a, w) => a + A.wVolume(w), 0), sets: L.reduce((a, w) => a + w.items.reduce((b, i) => b + eff(i.sets).length, 0), 0), recs: L.reduce((a, w) => a + (w.records || 0), 0), pts: L.reduce((a, w) => a + pts(w), 0) };
}
function stagnant() {
  const from = Date.now() - 8 * WEEK, out = [];
  const byEx = {}; db().workouts.filter(w => w.start >= from).sort((a, b) => a.start - b.start).forEach(w => w.items.forEach(i => {
    const b = Math.max(0, ...eff(i.sets).map(s => A.e1rm(A.num(s.kg), A.num(s.reps)))); if (b > 0) (byEx[i.exId] = byEx[i.exId] || []).push(b); }));
  Object.entries(byEx).forEach(([id, L]) => { if (L.length < 4) return; const last = L.slice(-3), before = L.slice(0, -3);
    if (Math.max(...last) <= Math.max(...before) * 1.005) out.push({ id, n: L.length, best: Math.max(...before) }); });
  return out;
}
function lagging() {
  const P = A.Programa; if (!P) return [];
  const ms = P.muscleSets(db().workouts.filter(w => w.start >= Date.now() - 30 * DAY));
  const L = P.MAJOR.map(m => [m, ms[m] || 0]), tot = L.reduce((a, x) => a + x[1], 0); if (tot < 20) return [];
  const sorted = L.map(x => x[1]).sort((a, b) => a - b), med = sorted[Math.floor(sorted.length / 2)];
  return L.filter(([, n]) => n < Math.max(4, med * 0.4)).map(([m, n]) => ({ m, n }));
}
const dTxt = (a, b, f = A.fmtN) => { const d = a - b; return d ? `<span style="color:${d > 0 ? 'var(--ok)' : 'var(--bad)'}">${d > 0 ? '+' : '−'}${f(Math.abs(d))}</span>` : '<span class="mut">=</span>'; };
on('inicioTop', () => {
  if (!db().workouts.length) return '';
  const ws = A.weekStart(Date.now()), cur = weekStats(ws), last = weekStats(ws - WEEK), prev = weekStats(ws - 2 * WEEK), st = streak();
  const sg = stagnant(), lg = lagging();
  return `<div class="card"><div class="row"><h3 class="sp" style="margin:0">Tu semana</h3><a class="sm" href="#/logros">${st.n ? `<i class="ic ic-timer"></i> Racha ${st.n} sem.` : 'Logros'}</a></div>
    <div class="stats"><div><span>Entrenos</span><b>${cur.n}</b></div><div><span>Puntos</span><b>${cur.pts}</b></div><div><span>Volumen</span><b>${A.fW(cur.vol)}</b></div></div>
    ${last.n ? `<div class="sm" style="margin-top:4px">Semana pasada: ${last.n} entrenos (${dTxt(last.n, prev.n, x => x)}), ${A.fW(last.vol)} (${dTxt(A.toU(last.vol), A.toU(prev.vol))}), ${last.sets} series, ${last.recs} récords, ${last.pts} puntos</div>` : ''}
    ${!st.thisWeek && st.n ? `<div class="sm" style="margin-top:6px;color:var(--warn)">Entrena esta semana para no perder tu racha de ${st.n} semanas.</div>` : ''}
    ${sg.length || lg.length ? `<div class="sm" style="margin-top:8px">${sg.slice(0, 2).map(s => `<div>⚠ <b>${esc(A.exName(s.id))}</b> lleva 3 sesiones sin mejorar. <a href="#/estadisticas">Ver</a></div>`).join('')}${lg.length ? `<div>⚠ Músculos con poco trabajo este mes: ${lg.map(x => esc(x.m)).join(', ')}</div>` : ''}</div>` : ''}</div>`;
});
on('stats', () => {
  const sg = stagnant(), lg = lagging(), st = streak();
  return `<div class="card"><h3>Puntos y racha</h3><div class="stats"><div><span>Racha actual</span><b>${st.n} sem.</b></div><div><span>Mejor racha</span><b>${st.best} sem.</b></div><div><span>Puntos totales</span><b>${db().workouts.reduce((a, w) => a + pts(w), 0)}</b></div></div>
    <div class="xs mut">Puntos: 10 por entreno, 1 por serie efectiva, 5 por cada ejercicio en el que superas tu volumen anterior y 10 por récord.</div></div>
    <div class="card"><h3>Estancamiento</h3>${sg.length ? sg.map(s => `<div class="sm" style="margin:6px 0"><b>${esc(A.exName(s.id))}</b>: ${s.n} sesiones en 8 semanas y las 3 últimas sin superar ${A.fW(s.best)} de 1RM estimado.<div class="xs mut">Prueba otro rango de repeticiones, una semana de descarga o una variante.</div></div>`).join('') : '<div class="sm mut">Ningún ejercicio estancado en las últimas 8 semanas.</div>'}</div>
    ${lg.length ? `<div class="card"><h3>Músculos rezagados</h3><div class="sm">Este mes: ${lg.map(x => `${esc(x.m)} (${A.fmtN(x.n)} series)`).join(', ')}. Añade 2-4 series semanales de cada uno.</div></div>` : ''}`;
});
on('perfilTop', () => { const st = streak(), a = achievements().filter(x => x.ok).length; return db().workouts.length ? `<a class="card row" href="#/logros" style="text-decoration:none;color:inherit"><i class="ic ic-trophy" style="font-size:24px;color:#ffc400"></i><div class="sp"><div class="b">${a} logros · racha ${st.n} sem.</div><div class="xs mut">${db().workouts.reduce((s, w) => s + pts(w), 0)} puntos en total</div></div><span class="mut">›</span></a>` : ''; });
on('perfilPanel', () => `<a class="btn" href="#/fotos"><i class="ic ic-video"></i> Fotos</a><a class="btn" href="#/logros"><i class="ic ic-trophy"></i> Logros</a>`);
on('perfilLinks', () => `<a class="it" href="#/fotos" style="text-decoration:none;color:inherit"><i class="ic ic-video"></i> <span class="sp b">Fotos de progreso</span></a><a class="it" href="#/logros" style="text-decoration:none;color:inherit"><i class="ic ic-trophy"></i> <span class="sp b">Logros y racha</span></a>`);
on('workout', w => `<div class="sm" style="margin:-4px 0 12px 4px"><b>+${pts(w)} puntos</b>${w.mood ? ` · Antes de entrenar: sueño ${esc(w.mood.sleep)}/5, energía ${esc(w.mood.energy)}/5` : ''}</div>`);
X.nav.logros = 'perfil';
X.routes.logros = () => {
  A.setHeader('Logros', '#/perfil'); const L = achievements(), st = streak();
  A.view.innerHTML = `<div class="card"><div class="stats"><div><span>Racha</span><b>${st.n} sem.</b></div><div><span>Mejor</span><b>${st.best} sem.</b></div><div><span>Logros</span><b>${L.filter(x => x.ok).length}/${L.length}</b></div></div></div>
    <div class="card" style="display:grid;gap:8px">${L.map(x => `<div class="ach ${x.ok ? '' : 'off'}"><i class="ic ic-${x.ic}" style="color:${x.ok ? '#ffc400' : 'inherit'}"></i><div><div class="b sm">${esc(x.t)}</div><div class="xs mut">${esc(x.d)}</div></div></div>`).join('')}</div>`;
};

/* ---------- Peso: media semanal y ritmo ---------- */
on('meas', () => {
  const L = db().measures.filter(m => m.type === 'Peso corporal'); if (L.length < 2) return '';
  const ws = A.weekStart(Date.now()), avg = k => { const x = L.filter(m => m.date >= ws - k * WEEK && m.date < ws - (k - 1) * WEEK); return x.length ? x.reduce((a, m) => a + m.value, 0) / x.length : null; };
  const rows = [0, 1, 2, 3, 4].map(k => [k, avg(k)]).filter(x => x[1] != null);
  if (!rows.length) return '';
  const first = rows[rows.length - 1], last = rows[0], weeks = first[0] - last[0], rate = weeks ? (last[1] - first[1]) / weeks : 0;
  return `<div class="card"><h3>Peso: media semanal</h3>${rows.map(([k, v]) => `<div class="sm row" style="margin:4px 0"><span class="sp">${k === 0 ? 'Esta semana' : k === 1 ? 'Semana pasada' : 'Hace ' + k + ' semanas'}</span><b>${A.fmtN(A.toU(v))} ${A.U()}</b></div>`).join('')}
    ${weeks ? `<div class="sm" style="margin-top:6px">Ritmo: <b>${rate > 0 ? '+' : ''}${A.fmtN(A.toU(rate))} ${A.U()}/semana</b> <span class="mut">(${A.fmtN(Math.abs(rate / last[1] * 100))} % del peso)</span></div>` : ''}
    <div class="xs mut">La media semanal suaviza las subidas y bajadas de agua y comida.</div></div>`;
});

/* ---------- Fotos de progreso ---------- */
const POSES = { frente: 'Frente', perfil: 'Perfil', espalda: 'Espalda' };
let photos = null, cmp = [], shown = { list: [], own: true }; // shown: las fotos en pantalla (propias o de un cliente)
X.onLogout.push(() => { photos = null; cmp = []; shown = { list: [], own: true }; PC.clear(); });
function shrink(file) {
  return new Promise((ok, ko) => { const img = new Image(), u = URL.createObjectURL(file);
    img.onload = () => { const k = Math.min(1, 900 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u); ok(c.toDataURL('image/jpeg', 0.75)); };
    img.onerror = () => ko(new Error('No se pudo leer la imagen')); img.src = u; });
}
function photosHtml(L, own) {
  shown = { list: L, own };
  if (!L.length) return '<div class="card"><div class="empty">Aún no hay fotos.' + (own ? '<br>Hazte una cada 2-4 semanas con la misma luz y postura.' : '') + '</div></div>';
  const byDate = {}; L.forEach(p => { const k = A.fdate(p.date); (byDate[k] = byDate[k] || []).push(p); });
  return Object.entries(byDate).map(([d, P]) => `<div class="card"><div class="sm b" style="margin-bottom:6px">${esc(d)}</div><div class="photos">${P.map(p => `<div style="position:relative"><img src="${esc(p.data)}" data-a="photoView" data-id="${esc(p.id)}" alt=""><div class="xs mut" style="text-align:center">${esc(POSES[p.pose] || '')}${cmp.includes(p.id) ? ' · ✓' : ''}</div></div>`).join('')}</div></div>`).join('');
}
X.nav.fotos = 'perfil';
X.routes.fotos = async () => {
  A.setHeader('Fotos de progreso', '#/perfil', '<button class="btn-s btn-p" data-a="photoAdd"><i class="ic ic-plus"></i> Añadir</button>');
  A.view.innerHTML = '<div class="empty">Cargando…</div>';
  try { photos = (await A.api('/photos')).photos; } catch (e) { A.view.innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
  if (!(location.hash || '').startsWith('#/fotos')) return;
  const two = cmp.map(id => photos.find(p => p.id === id)).filter(Boolean);
  A.view.innerHTML = (two.length === 2 ? `<div class="card"><div class="row"><h3 class="sp" style="margin:0">Comparación</h3><button class="btn-s" data-a="photoCmpClear">Quitar</button></div><div class="grid2" style="margin-top:8px">${two.sort((a, b) => a.date - b.date).map(p => `<div><img src="${esc(p.data)}" style="width:100%;border-radius:8px"><div class="xs mut" style="text-align:center">${A.fdate(p.date)}</div></div>`).join('')}</div></div>` : '')
    + `<div class="xs mut" style="margin:0 4px 10px">Toca una foto para verla, compararla o borrarla. Las fotos se guardan en tu cuenta del servidor; tu entrenador solo las ve si lo permites en Ajustes.</div>` + photosHtml(photos, true);
};
X.actions.photoAdd = () => {
  const m = A.modal(`<h2>Nueva foto</h2><label class="sm mut">Postura</label><select id="fp">${Object.entries(POSES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
    <label class="sm mut" style="display:block;margin-top:8px">Fecha</label><input id="fd" type="date" value="${new Date().toISOString().slice(0, 10)}">
    <input id="ff" type="file" accept="image/*" style="margin-top:10px"><div class="row" style="margin-top:12px"><button class="btn sp" data-x="c">Cancelar</button><button class="btn btn-p sp" data-x="s">Subir</button></div>`);
  m.addEventListener('click', async e => { const x = e.target.closest('[data-x]'); if (!x) return; if (x.dataset.x === 'c') return A.closeModal();
    const f = $('#ff', m).files[0]; if (!f) return A.toast('Elige una foto'); x.disabled = true;
    try { const data = await shrink(f); await A.api('/photos', { method: 'POST', body: { data, pose: $('#fp', m).value, date: new Date($('#fd', m).value + 'T12:00').getTime() || Date.now() } }); A.closeModal(); A.toast('Foto guardada'); A.route(); }
    catch (err) { x.disabled = false; A.toast(err.message); } });
};
X.actions.photoView = d => {
  const p = shown.list.find(x => x.id === d.id); if (!p) return;
  const m = A.modal(`<img src="${esc(p.data)}" style="width:100%;border-radius:10px"><div class="sm mut" style="margin:6px 0">${A.fdate(p.date)} · ${esc(POSES[p.pose] || '')}</div>
    ${shown.own ? `<div class="grid2"><button class="btn" data-x="cmp">${cmp.includes(p.id) ? 'Quitar de la comparación' : 'Comparar'}</button><button class="btn btn-d" data-x="del">Borrar</button></div>` : ''}<button class="btn btn-w" data-x="c" style="margin-top:8px">Cerrar</button>`);
  m.addEventListener('click', async e => { const x = e.target.closest('[data-x]'); if (!x) return;
    if (x.dataset.x === 'cmp') { cmp = cmp.includes(p.id) ? cmp.filter(i => i !== p.id) : cmp.concat(p.id).slice(-2); A.closeModal(); A.route(); if (cmp.length === 1) A.toast('Elige otra foto para comparar'); }
    if (x.dataset.x === 'del' && await A.ask('¿Borrar esta foto?')) { try { await A.api('/photos/' + p.id, { method: 'DELETE' }); cmp = cmp.filter(i => i !== p.id); A.closeModal(); A.route(); } catch (err) { A.toast(err.message); } }
    if (x.dataset.x === 'c') A.closeModal(); });
};
X.actions.photoCmpClear = () => { cmp = []; A.route(); };

A.Progreso = { pts, calcPoints, streak, achievements, weekStats, stagnant, lagging, photosHtml };
})();
