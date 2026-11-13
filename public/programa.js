/* Programa: constructor de rutinas (superseries, escritura rápida, series por músculo, programa por días,
   copiar semana, vista previa) y rutinas inteligentes (biblioteca etiquetada, alternativas, entreno exprés,
   entreno en otro lugar, generador por cuestionario y validador). Todo funciona en el dispositivo, sin servicios externos. */
(() => {
'use strict';
const A = window.App, X = A.EXT, esc = A.esc, $ = A.$;
const on = (n, f) => { (X.hooks[n] = X.hooks[n] || []).push(f); };
const db = () => A.db;

/* ---------- Biblioteca etiquetada ---------- */
const MAJOR = ['Pecho', 'Espalda', 'Hombros', 'Cuádriceps', 'Isquiotibiales', 'Glúteos', 'Bíceps', 'Tríceps'];
const grp = m => /Espalda Baja/.test(m || '') ? 'Espalda baja' : /Dorsales|Espalda/.test(m || '') ? 'Espalda' : (m || 'Otros');
const PAT = { 'empuje-h': 'Empuje horizontal', 'empuje-v': 'Empuje vertical', 'tiron-h': 'Tirón horizontal', 'tiron-v': 'Tirón vertical', rodilla: 'Dominante de rodilla', cadera: 'Dominante de cadera', aislamiento: 'Aislamiento', core: 'Core', cardio: 'Cardio' };
const INJ = { hombro: 'Hombro', lumbar: 'Zona lumbar', rodilla: 'Rodilla', codo: 'Codo', muneca: 'Muñeca' };
const LVL = { principiante: 1, intermedio: 2, avanzado: 3 };
const TC = new WeakMap(); // caché de etiquetas por ejercicio
function tag(e) {
  if (!e) return { pattern: 'aislamiento', level: 'intermedio', avoid: [] };
  const c = TC.get(e); if (c && c.n === e.name) return c;
  const n = e.name.toLowerCase(), m = e.muscle || '', p = e.profile || 'generic';
  let pattern;
  if (m === 'Cardio') pattern = 'cardio';
  else if (m === 'Abdominales') pattern = 'core';
  else if (p === 'hpress') pattern = 'empuje-h';
  else if (p === 'vpress') pattern = 'empuje-v';
  else if (p === 'pull') pattern = /jalón|dominada|pull.?up|chin|pullover|pull over/.test(n) ? 'tiron-v' : 'tiron-h';
  else if (p === 'squat') pattern = /extensi/.test(n) ? 'aislamiento' : 'rodilla';
  else if (p === 'hinge') pattern = 'cadera';
  else if (['curl', 'ext', 'lateral'].includes(p)) pattern = 'aislamiento';
  else if (m === 'Pecho') pattern = /apertura|cruce|pec deck|contractor|cable cruz/.test(n) ? 'aislamiento' : 'empuje-h';
  else if (m === 'Cuádriceps') pattern = /extensi/.test(n) ? 'aislamiento' : 'rodilla';
  else if (m === 'Isquiotibiales') pattern = /curl/.test(n) ? 'aislamiento' : 'cadera';
  else if (m === 'Glúteos') pattern = /abducci|patada|kickback/.test(n) ? 'aislamiento' : 'cadera';
  else if (m === 'Espalda Baja') pattern = 'cadera';
  else if (/Dorsales|Espalda/.test(m)) pattern = /jalón|dominada|pull/.test(n) ? 'tiron-v' : /remo|row|face pull|tirón/.test(n) ? 'tiron-h' : 'aislamiento';
  else if (m === 'Hombros') pattern = /press|arnold|empuje/.test(n) ? 'empuje-v' : 'aislamiento';
  else pattern = 'aislamiento';
  const eq = e.equip || 'Otro';
  let level = 'intermedio';
  if (/olímpic|arrancada|cargada|snatch|clean|muscle.?up|pistol|bandera|pino|handstand|déficit|zercher|jefferson|nórdico|nordic/.test(n)) level = 'avanzado';
  else if (['Máquina', 'Cable', 'Banda'].includes(eq) || pattern === 'aislamiento' || pattern === 'cardio') level = 'principiante';
  const avoid = [];
  if (pattern === 'empuje-v' || /fondos|dips|tras nuca|detrás de la cabeza|upright|remo al mentón|remo vertical/.test(n)) avoid.push('hombro');
  if ((pattern === 'cadera' && eq === 'Barra') || /buenos días|sentadilla \(barra\)|remo con barra|remo inclinado|good morning|peso muerto/.test(n)) avoid.push('lumbar');
  if (/zancada|búlgara|salto|pistol|sentadilla profunda|extensión de pierna|sissy/.test(n) || (pattern === 'rodilla' && eq === 'Barra')) avoid.push('rodilla');
  if (/francés|rompecráneos|skull|fondos|sobre la cabeza|tras nuca/.test(n)) avoid.push('codo');
  if (/flexi[oó]n|push.?up|frontal|front squat|barra recta/.test(n)) avoid.push('muneca');
  const t = { n: e.name, pattern, level, avoid: [...new Set(avoid)] }; TC.set(e, t); return t;
}

const PLACES = {
  gimnasio: { label: 'Gimnasio completo', eq: null },
  hotel: { label: 'Gimnasio de hotel', eq: ['Ninguno', 'Mancuerna', 'Máquina', 'Cable', 'Banda', 'Otro'] },
  mancuernas: { label: 'Casa con mancuernas', eq: ['Ninguno', 'Mancuerna', 'Banda', 'Pesa rusa', 'Disco'] },
  casa: { label: 'Casa sin material', eq: ['Ninguno', 'Banda', 'Suspensión'] }
};
const eqOk = (e, place) => { const L = PLACES[place] && PLACES[place].eq; return !L || L.includes(e.equip || 'Otro'); };
const useCount = () => { const c = {}; db().workouts.forEach(w => w.items.forEach(i => c[i.exId] = (c[i.exId] || 0) + 1)); return c; };
/* Alternativas: mismo patrón y músculo; prioriza lo que ya has hecho y el material disponible */
function alternatives(exId, o = {}) {
  const e = A.exById(exId); if (!e) return [];
  const t = tag(e), used = useCount(), g = grp(e.muscle);
  return db().exercises.filter(x => x.id !== exId && grp(x.muscle) === g && tag(x).pattern === t.pattern)
    .filter(x => !o.place || eqOk(x, o.place)).filter(x => !(o.avoid || []).some(a => tag(x).avoid.includes(a)))
    .map(x => ({ x, s: (used[x.id] || 0) * 3 + (x.howto ? 2 : 0) + (x.equip !== e.equip ? 1 : 0) - (x.custom ? 1 : 0) - Math.abs(LVL[tag(x).level] - LVL[t.level]) }))
    .sort((a, b) => b.s - a.s || a.x.name.localeCompare(b.x.name)).slice(0, o.n || 8).map(a => a.x);
}
function pickAlt(exId, cb, o = {}) {
  const L = alternatives(exId, o), e = A.exById(exId);
  const m = A.modal(`<div class="row"><h2 class="sp">Alternativas</h2><button class="ib" data-x="close"><i class="ic ic-x"></i></button></div>
    <div class="sm mut" style="margin-bottom:8px">${esc(e ? e.name : '')} · ${PAT[tag(e).pattern]} · ${esc(grp(e && e.muscle))}</div>
    <div class="list">${L.map(x => `<div class="it" data-x="pick" data-id="${esc(x.id)}" style="cursor:pointer">${A.thumb(x)}<div class="sp"><div class="b sm">${esc(x.name)}</div><div class="xs mut">${esc(x.equip || '')} · ${tag(x).level}</div></div></div>`).join('') || '<div class="empty">No hay alternativas con esos filtros</div>'}</div>
    <button class="btn btn-w" data-x="all" style="margin-top:10px">Ver toda la biblioteca</button>`);
  m.onclick = ev => { const x = ev.target.closest('[data-x]'); if (!x) return; A.closeModal();
    if (x.dataset.x === 'pick') cb(x.dataset.id); if (x.dataset.x === 'all') A.openPicker(cb); };
}
X.exMenu.alt = ei => { const it = A.active.items[ei]; pickAlt(it.exId, id => { it.exId = id; A.saveActive(); A.renderActive(); }); };
on('exMenu', () => '<div class="it" data-x="alt"><i class="ic ic-swap"></i> Alternativas parecidas</div>');

/* ---------- Superseries ---------- */
function ssLetter(items, ei) { const seen = []; for (let i = 0; i <= ei; i++) { const s = items[i].ss; if (s && !seen.includes(s)) seen.push(s); } return String.fromCharCode(64 + seen.indexOf(items[ei].ss) + 1); }
on('ssLabel', (items, ei) => { const it = items[ei]; if (!it.ss) return ''; const first = !items[ei - 1] || items[ei - 1].ss !== it.ss; return `<div class="sslab">${first ? 'Superserie ' + ssLetter(items, ei) : '↳ Superserie ' + ssLetter(items, ei)}</div>`; });
on('activeItem', (it, ei) => X.hooks.ssLabel[0](A.active.items, ei));
on('editorItem', (r, it, ei) => {
  const nx = r.items[ei + 1], linked = it.ss && nx && nx.ss === it.ss;
  return (nx ? `<button class="btn-s" data-a="ssLink" data-ei="${ei}" title="Superserie con el siguiente">${linked ? '✂ Separar' : '⇅ Superserie'}</button>` : '') +
    `<input data-q="${ei}" placeholder="3x8-10 rir2" title="Escritura rápida" style="width:120px;padding:6px 8px;font-size:13px;margin-left:6px">`;
});
X.actions.ssLink = d => {
  const r = db().routines.find(r => r.id === A.view.dataset.rid); if (!r) return;
  const ei = +d.ei, it = r.items[ei], nx = r.items[ei + 1]; if (!nx) return;
  if (it.ss && nx.ss === it.ss) {
    nx.ss = ''; let j = ei + 2; const old = it.ss, rest = []; while (r.items[j] && r.items[j].ss === old) rest.push(r.items[j++]);
    if (rest.length === 1) rest[0].ss = ''; else if (rest.length) { const g = A.uid().slice(0, 5); rest.forEach(x => x.ss = g); }
    if (!r.items[ei - 1] || r.items[ei - 1].ss !== old) it.ss = '';
  } else { const g = it.ss || A.uid().slice(0, 5), og = nx.ss; it.ss = g; r.items.forEach(x => { if (og && x.ss === og) x.ss = g; }); nx.ss = g; }
  A.save(); A.route();
};
/* Escritura rápida sobre un ejercicio ya añadido */
document.addEventListener('change', e => {
  const el = e.target; if (el.dataset.q == null) return;
  const r = db().routines.find(r => r.id === A.view.dataset.rid); if (!r) return;
  const it = r.items[+el.dataset.q], q = A.parseQuick(el.value); if (!it || !el.value.trim()) return;
  const W = q.w != null ? +q.w : it.sets.filter(s => s.type === 'W').length, N = q.n != null ? +q.n : it.sets.filter(s => s.type !== 'W').length;
  const oldN = it.sets.filter(s => s.type !== 'W'), kg = q.kg ? Math.round(A.fromU(q.kg) * 10000) / 10000 : null;
  it.sets = [...Array(W)].map(() => ({ type: 'W', kg: '', reps: '' })).concat([...Array(N)].map((_, i) => ({ type: (oldN[i] || {}).type || 'N', kg: kg != null ? kg : (oldN[i] || {}).kg || '', reps: (oldN[i] || {}).reps || '' })));
  it.target = Object.assign({}, it.target || {}, q.reps ? { reps: q.reps } : {}, q.rir ? { rir: q.rir } : {}, q.rpe ? { rpe: q.rpe } : {});
  if (q.rest) it.rest = A.clampRest(q.rest);
  A.save(); A.route(); A.toast('Aplicado');
});

/* ---------- Series por músculo, duración estimada y validador ---------- */
function muscleSets(routines) {
  const c = {};
  routines.forEach(r => r.items.forEach(i => { const e = A.exById(i.exId); if (!e) return; const n = i.sets.filter(s => s.type !== 'W').length;
    const g = grp(e.muscle); c[g] = (c[g] || 0) + n;
    String(e.secondary || '').split(/[,;]/).map(s => s.trim()).filter(Boolean).forEach(s => { const g2 = grp(s); if (g2 !== g) c[g2] = (c[g2] || 0) + n / 2; }); }));
  return c;
}
const estMin = r => Math.round(r.items.reduce((a, i) => { const rest = i.rest === '' || i.rest == null ? db().settings.rest : +i.rest; return a + i.sets.length * (40 + (i.sets.length ? rest : 0)); }, 0) / 60 + r.items.length * 1.5);
function validate(routines, prof = {}) {
  const out = [], ms = muscleSets(routines), ok = t => out.push({ ok: true, t }), w = t => out.push({ ok: false, t });
  const pat = {}; routines.forEach(r => r.items.forEach(i => { const p = tag(A.exById(i.exId)).pattern; pat[p] = (pat[p] || 0) + i.sets.filter(s => s.type !== 'W').length; }));
  const push = (pat['empuje-h'] || 0) + (pat['empuje-v'] || 0), pull = (pat['tiron-h'] || 0) + (pat['tiron-v'] || 0), legs = (pat.rodilla || 0) + (pat.cadera || 0);
  const many = routines.length > 1, lo = many ? 6 : 2, hi = many ? 25 : 12;
  MAJOR.forEach(m => { const n = ms[m] || 0; if (!many && !n) return; if (n < lo) w(`${m}: ${A.fmtN(n)} series ${many ? 'a la semana' : 'en la sesión'} (poco volumen)`); else if (n > hi) w(`${m}: ${A.fmtN(n)} series (mucho volumen, cuidado con la recuperación)`); });
  if (push + pull) { const ratio = push / Math.max(1, pull); if (ratio > 1.5) w(`Mucho más empuje (${push}) que tirón (${pull}): añade remos o jalones`); else if (ratio < 0.67) w(`Mucho más tirón (${pull}) que empuje (${push})`); else ok(`Empuje y tirón equilibrados (${push} / ${pull})`); }
  if (many && !legs) w('No hay trabajo de pierna en todo el programa');
  routines.forEach(r => {
    const m = estMin(r);
    if (prof.min && m > prof.min * 1.15) w(`${r.name}: unos ${m} min, más de los ${prof.min} disponibles`); else if (m > 95) w(`${r.name}: unos ${m} min (sesión muy larga)`);
    const ids = r.items.map(i => i.exId), dup = ids.filter((x, k) => ids.indexOf(x) !== k);
    if (dup.length) w(`${r.name}: ${A.exName(dup[0])} aparece repetido`);
    if (r.items.length > 10) w(`${r.name}: ${r.items.length} ejercicios, quizá demasiados`);
  });
  if (prof.avoid && prof.avoid.length) routines.forEach(r => r.items.forEach(i => { const t = tag(A.exById(i.exId)); const bad = t.avoid.filter(a => prof.avoid.includes(a)); if (bad.length) w(`${A.exName(i.exId)}: precaución por ${bad.map(b => INJ[b]).join(', ').toLowerCase()}`); }));
  if (!out.some(x => !x.ok)) ok('Sin problemas detectados');
  return out;
}
const valHtml = L => L.map(x => `<div class="sm" style="margin:4px 0;color:${x.ok ? 'var(--ok)' : 'var(--warn)'}">${x.ok ? '✓' : '⚠'} <span style="color:var(--fg,inherit)">${esc(x.t)}</span></div>`).join('');
function msHtml(ms) {
  const L = Object.entries(ms).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]); if (!L.length) return '<div class="sm mut">Añade ejercicios para ver el reparto</div>';
  const mx = L[0][1];
  return L.map(([m, n]) => `<div class="sm row" style="margin:4px 0"><span style="width:110px">${esc(m)}</span><div class="sp prog" style="margin:0"><div style="width:${Math.round(n / mx * 100)}%"></div></div><b style="width:34px;text-align:right">${A.fmtN(n)}</b></div>`).join('');
}
on('editorTop', r => {
  const sameF = r.folder ? db().routines.filter(x => !x.remote && x.folder === r.folder && !!x.forUser === !!r.forUser && (x.forUser || '') === (r.forUser || '')) : [];
  return `<div class="card"><div class="row"><h3 class="sp" style="margin:0">Series por músculo</h3><span class="xs mut">≈ ${estMin(r)} min</span></div>
    <div style="margin-top:8px">${msHtml(muscleSets([r]))}</div>
    ${sameF.length > 1 ? `<div class="xs mut" style="margin-top:8px">En la carpeta “${esc(r.folder)}” (semana): ${Object.entries(muscleSets(sameF)).filter(([m]) => MAJOR.includes(m)).map(([m, n]) => esc(m) + ' ' + A.fmtN(n)).join(' · ')}</div>` : ''}
    <div class="row" style="margin-top:10px"><button class="btn-s sp" data-a="valR" data-id="${esc(r.id)}">Revisar rutina</button>${r.forUser ? `<button class="btn-s sp" data-a="previewR" data-id="${esc(r.id)}">Vista previa del usuario</button>` : ''}</div></div>`;
});
X.actions.valR = d => { const r = db().routines.find(x => x.id === d.id); if (!r) return; const m = A.modal(`<h2>Revisión de ${esc(r.name)}</h2>${valHtml(validate([r]))}<button class="btn btn-w" data-x="c" style="margin-top:12px">Cerrar</button>`); m.onclick = e => { if (e.target.closest('[data-x]')) A.closeModal(); }; };
X.actions.previewR = d => {
  const r = db().routines.find(x => x.id === d.id); if (!r) return;
  const m = A.modal(`<div class="row"><h2 class="sp">Así lo verá</h2><button class="ib" data-x="c"><i class="ic ic-x"></i></button></div>
    <div class="sm mut" style="margin-bottom:8px">Rutina de tu entrenador ${esc(A.meName())}. Solo él puede modificarla.</div>${r.notes ? `<div class="cue"><i class="ic ic-bulb"></i><span>${esc(r.notes).replace(/\n/g, '<br>')}</span></div>` : ''}
    ${r.items.map((it, ei) => { const tl = A.targetLine(it.target), nW = it.sets.filter(s => s.type === 'W').length; return `<div class="card${it.ss ? ' ss' : ''}" style="margin-top:8px">${X.hooks.ssLabel[0](r.items, ei)}<div class="ex-h">${A.thumb(A.exById(it.exId))}<b>${esc(A.exName(it.exId))}</b></div>
      <div class="sm" style="margin-top:6px">${nW ? nW + ' de calentamiento · ' : ''}${it.sets.length - nW} series${it.rest !== '' && it.rest != null ? ' · Descanso ' + A.restTxt(it.rest) : ''}</div>
      ${tl ? `<div class="sm" style="color:var(--acc)">Objetivo: ${esc(tl)}</div>` : ''}${it.cue ? `<div class="cue"><i class="ic ic-bulb"></i><span>${esc(it.cue).replace(/\n/g, '<br>')}</span></div>` : ''}</div>`; }).join('')}`);
  m.onclick = e => { if (e.target.closest('[data-x]')) A.closeModal(); };
};

/* ---------- Programa por días: siguiente día y menú de carpeta ---------- */
const inFolder = f => db().routines.filter(r => !r.forUser && (r.folder || 'Mis rutinas') === f);
function nextOf(L) {
  if (!L.length) return null; const ids = L.map(r => r.id);
  const last = A.sortedW().find(w => ids.includes(w.routineId));
  return last ? L[(ids.indexOf(last.routineId) + 1) % L.length] : L[0];
}
on('folder', (f, L) => { if (L.length < 2) return ''; const n = nextOf(L); return n ? `<div class="sm" style="margin:-4px 4px 8px;color:var(--acc)">Siguiente día del programa: <b>${esc(n.name)}</b> <button class="btn-s btn-p" data-a="startR" data-id="${esc(n.id)}" style="margin-left:6px">Empezar</button></div>` : ''; });
on('rutinasTop', () => {
  const last = A.sortedW().find(w => w.routineId && db().routines.some(r => r.id === w.routineId));
  let h = '';
  if (last) { const r = db().routines.find(r => r.id === last.routineId), L = inFolder(r.folder || 'Mis rutinas'); const n = L.length > 1 ? nextOf(L) : null;
    if (n) h += `<div class="card" style="background:#13283f"><div class="xs mut">Te toca</div><div class="row"><div class="sp"><div class="b">${esc(n.name)}</div><div class="xs mut">${esc(r.folder || 'Mis rutinas')} · después de ${esc(r.name)}</div></div><button class="btn btn-p btn-s" data-a="startR" data-id="${esc(n.id)}">Empezar</button></div></div>`; }
  return h + `<div class="grid2" style="margin-bottom:12px"><button class="btn" data-a="express"><i class="ic ic-timer"></i> Entreno exprés</button><button class="btn" data-a="otherPlace"><i class="ic ic-swap"></i> Entreno en otro lugar</button></div>`;
});
on('rutinasLinks', () => A.MOBILE ? `<a class="btn" href="#/plan" style="grid-column:span 2"><i class="ic ic-target"></i> Crear plan con cuestionario</a>` : `<a class="it" href="#/plan" style="text-decoration:none;color:inherit"><i class="ic ic-target"></i> <span class="sp b">Crear plan con cuestionario</span></a>`);
X.actions.fMenu = async d => {
  const f = d.v, L = inFolder(f);
  const m = A.modal(`<h2>${esc(f)}</h2><div class="list">
    <div class="it" data-x="dup"><i class="ic ic-copy"></i> <span class="sp">Copiar semana (duplicar carpeta)</span></div>
    <div class="it" data-x="ren"><i class="ic ic-pencil"></i> <span class="sp">Renombrar carpeta</span></div>
    <div class="it" data-x="val"><i class="ic ic-check"></i> <span class="sp">Revisar el programa</span></div>
    ${f !== 'Mis rutinas' ? '<div class="it" data-x="del" style="color:var(--bad)"><i class="ic ic-trash"></i> <span class="sp">Quitar carpeta (las rutinas pasan a Mis rutinas)</span></div>' : ''}</div>`);
  m.onclick = async ev => { const x = ev.target.closest('[data-x]'); if (!x) return; A.closeModal(); const D = db();
    if (x.dataset.x === 'dup') { const nf = ((await A.askText('Nombre de la copia', f + ' (semana 2)')) || '').trim(); if (!nf) return; if (!D.folders.includes(nf)) D.folders.push(nf); L.forEach(r => { const c = JSON.parse(JSON.stringify(r)); c.id = A.uid(); c.folder = nf; D.routines.push(c); }); A.save(); A.toast('Semana copiada'); A.route(); }
    if (x.dataset.x === 'ren') { const nf = ((await A.askText('Nuevo nombre', f)) || '').trim(); if (!nf || nf === f) return; L.forEach(r => r.folder = nf === 'Mis rutinas' ? '' : nf); D.folders = D.folders.map(y => y === f ? nf : y); A.save(); A.route(); }
    if (x.dataset.x === 'val') { const mm = A.modal(`<h2>Revisión de “${esc(f)}”</h2><div class="sm mut" style="margin-bottom:6px">${L.length} días · series por semana</div>${msHtml(muscleSets(L))}<div style="margin-top:10px">${valHtml(validate(L))}</div><button class="btn btn-w" data-x="c" style="margin-top:12px">Cerrar</button>`); mm.onclick = e => { if (e.target.closest('[data-x]')) A.closeModal(); }; }
    if (x.dataset.x === 'del' && await A.ask(`¿Quitar la carpeta “${f}”? Las rutinas no se borran.`)) { L.forEach(r => r.folder = ''); D.folders = D.folders.filter(y => y !== f); A.save(); A.route(); }
  };
};

/* ---------- Entreno exprés y en otro lugar ---------- */
const clone = x => JSON.parse(JSON.stringify(x));
function fitTime(items, min) {
  items = clone(items); const T = min * 60;
  const est = () => items.reduce((a, i) => a + i.sets.length * (40 + (i.rest === '' || i.rest == null ? db().settings.rest : +i.rest)) + 90, 0);
  const iso = i => ['aislamiento', 'core', 'cardio'].includes(tag(A.exById(i.exId)).pattern);
  const steps = [
    () => items.forEach(i => { const w = i.sets.filter(s => s.type === 'W'); if (w.length > (iso(i) ? 0 : 1)) i.sets = i.sets.filter((s, k) => s.type !== 'W' || k === i.sets.indexOf(w[0]) && !iso(i)); }),
    () => items.forEach(i => { if (i.rest === '' || i.rest == null || +i.rest > 90) i.rest = Math.min(+i.rest || 90, iso(i) ? 60 : 90); }),
    () => items.forEach(i => { const n = i.sets.filter(s => s.type !== 'W'); if (n.length > 2) i.sets.splice(i.sets.lastIndexOf(n[n.length - 1]), 1); }),
  ];
  for (const st of steps) { if (est() <= T) break; st(); }
  for (let k = 0; k < 6 && est() > T; k++) steps[2]();
  while (est() > T && items.length > 2) { let j = -1; for (let k = items.length - 1; k >= 0; k--) if (iso(items[k])) { j = k; break; } items.splice(j < 0 ? items.length - 1 : j, 1); }
  return { items, min: Math.round(est() / 60) };
}
function adaptPlace(items, place, avoid = []) {
  const notes = [];
  const out = clone(items).map(i => { const e = A.exById(i.exId); if (!e || (eqOk(e, place) && !tag(e).avoid.some(a => avoid.includes(a)))) return i;
    const alt = alternatives(e.id, { place, avoid, n: 1 })[0] || anyFor(tag(e).pattern, grp(e.muscle), place, avoid);
    if (alt) { notes.push(`${e.name} → ${alt.name}`); return Object.assign(i, { exId: alt.id }); }
    notes.push(`${e.name}: sin alternativa, se quita`); return null; }).filter(Boolean);
  return { items: out, notes };
}
const anyFor = (pattern, g, place, avoid = []) => db().exercises.find(x => tag(x).pattern === pattern && eqOk(x, place) && !tag(x).avoid.some(a => avoid.includes(a)) && (!g || grp(x.muscle) === g))
  || db().exercises.find(x => tag(x).pattern === pattern && eqOk(x, place) && !tag(x).avoid.some(a => avoid.includes(a)));
const routineOpts = () => db().routines.filter(r => !r.forUser && r.items.length).map(r => `<option value="${esc(r.id)}">${esc(r.name)}${r.remote ? ' (entrenador)' : ''}</option>`).join('');
X.actions.express = () => {
  if (!db().routines.some(r => !r.forUser && r.items.length)) return A.toast('Primero crea una rutina');
  const m = A.modal(`<h2>Entreno exprés</h2><div class="sm mut" style="margin-bottom:8px">Recorta la rutina para que quepa en tu tiempo: primero calentamientos y descansos, luego series y por último los ejercicios accesorios.</div>
    <label class="sm mut">Rutina</label><select id="xr">${routineOpts()}</select>
    <label class="sm mut" style="display:block;margin-top:8px">Minutos disponibles</label><input id="xm" inputmode="numeric" value="30">
    <div id="xo" class="sm" style="margin-top:10px"></div><div class="row" style="margin-top:12px"><button class="btn sp" data-x="c">Cancelar</button><button class="btn btn-p sp" data-x="go">Empezar</button></div>`);
  const calc = () => { const r = db().routines.find(x => x.id === $('#xr', m).value), min = Math.max(10, A.num($('#xm', m).value) || 30); const f = fitTime(r.items, min);
    $('#xo', m).innerHTML = `≈ ${f.min} min (antes ≈ ${estMin(r)} min): ` + f.items.map(i => `${esc(A.exName(i.exId))} ×${i.sets.filter(s => s.type !== 'W').length}`).join(', '); return { r, f }; };
  m.addEventListener('input', calc); m.addEventListener('change', calc); calc();
  m.addEventListener('click', e => { const x = e.target.closest('[data-x]'); if (!x) return; if (x.dataset.x === 'c') return A.closeModal(); const { r, f } = calc(); A.closeModal(); A.startWorkout(r.name + ' (exprés)', f.items, r.id); });
};
X.actions.otherPlace = () => {
  if (!db().routines.some(r => !r.forUser && r.items.length)) return A.toast('Primero crea una rutina');
  const m = A.modal(`<h2>Entreno en otro lugar</h2><div class="sm mut" style="margin-bottom:8px">Cambia los ejercicios por otros del mismo patrón y músculo que puedas hacer con lo que tienes.</div>
    <label class="sm mut">Rutina</label><select id="pr">${routineOpts()}</select>
    <label class="sm mut" style="display:block;margin-top:8px">¿Dónde entrenas hoy?</label><select id="pp">${Object.entries(PLACES).filter(([k]) => k !== 'gimnasio').map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('')}</select>
    <div id="po" class="sm" style="margin-top:10px"></div><div class="row" style="margin-top:12px"><button class="btn sp" data-x="c">Cancelar</button><button class="btn btn-p sp" data-x="go">Empezar</button></div>`);
  const calc = () => { const r = db().routines.find(x => x.id === $('#pr', m).value), a = adaptPlace(r.items, $('#pp', m).value, db().settings.avoid || []);
    $('#po', m).innerHTML = a.notes.length ? a.notes.map(n => `<div>• ${esc(n)}</div>`).join('') : 'Todos los ejercicios sirven tal cual.'; return { r, a }; };
  m.addEventListener('change', calc); calc();
  m.addEventListener('click', e => { const x = e.target.closest('[data-x]'); if (!x) return; if (x.dataset.x === 'c') return A.closeModal(); const { r, a } = calc(); A.closeModal(); A.startWorkout(r.name + ' (' + PLACES[$('#pp', m) ? $('#pp', m).value : 'casa'].label.toLowerCase() + ')', a.items, null); });
};

/* ---------- Cuestionario y generador de planes ---------- */
const SPLITS = {
  2: [['Cuerpo completo A', 'F1'], ['Cuerpo completo B', 'F2']],
  3: [['Cuerpo completo A', 'F1'], ['Cuerpo completo B', 'F2'], ['Cuerpo completo C', 'F3']],
  4: [['Torso A', 'T1'], ['Pierna A', 'L1'], ['Torso B', 'T2'], ['Pierna B', 'L2']],
  5: [['Torso', 'T1'], ['Pierna', 'L1'], ['Empuje', 'PU'], ['Tirón', 'PL'], ['Pierna B', 'L2']],
  6: [['Empuje A', 'PU'], ['Tirón A', 'PL'], ['Pierna A', 'L1'], ['Empuje B', 'PU2'], ['Tirón B', 'PL2'], ['Pierna B', 'L2']]
};
// huecos: [patrón, grupo muscular (opcional)]
const DAYS = {
  F1: [['rodilla'], ['empuje-h'], ['tiron-v'], ['cadera'], ['aislamiento', 'Hombros'], ['aislamiento', 'Bíceps'], ['core']],
  F2: [['cadera'], ['empuje-v'], ['tiron-h'], ['rodilla'], ['aislamiento', 'Pecho'], ['aislamiento', 'Tríceps'], ['core']],
  F3: [['rodilla'], ['empuje-h'], ['tiron-h'], ['cadera'], ['tiron-v'], ['aislamiento', 'Pantorrillas'], ['core']],
  T1: [['empuje-h'], ['tiron-h'], ['empuje-v'], ['tiron-v'], ['aislamiento', 'Hombros'], ['aislamiento', 'Bíceps'], ['aislamiento', 'Tríceps']],
  T2: [['empuje-v'], ['tiron-v'], ['empuje-h'], ['tiron-h'], ['aislamiento', 'Pecho'], ['aislamiento', 'Tríceps'], ['aislamiento', 'Bíceps']],
  L1: [['rodilla'], ['cadera'], ['rodilla'], ['aislamiento', 'Isquiotibiales'], ['aislamiento', 'Pantorrillas'], ['core']],
  L2: [['cadera'], ['rodilla'], ['cadera'], ['aislamiento', 'Cuádriceps'], ['aislamiento', 'Glúteos'], ['core']],
  PU: [['empuje-h'], ['empuje-v'], ['empuje-h'], ['aislamiento', 'Hombros'], ['aislamiento', 'Tríceps'], ['aislamiento', 'Tríceps']],
  PU2: [['empuje-v'], ['empuje-h'], ['aislamiento', 'Pecho'], ['aislamiento', 'Hombros'], ['aislamiento', 'Tríceps']],
  PL: [['tiron-v'], ['tiron-h'], ['tiron-h'], ['aislamiento', 'Hombros'], ['aislamiento', 'Bíceps'], ['aislamiento', 'Bíceps']],
  PL2: [['tiron-h'], ['tiron-v'], ['cadera'], ['aislamiento', 'Espalda'], ['aislamiento', 'Bíceps']]
};
const GOALS = {
  hipertrofia: { label: 'Ganar músculo', c: [3, '6-10', 2, 120], i: [3, '10-15', 1, 75] },
  fuerza: { label: 'Ganar fuerza', c: [4, '3-6', 2, 180], i: [2, '8-12', 2, 90] },
  salud: { label: 'Salud y perder grasa', c: [3, '8-12', 3, 90], i: [2, '12-15', 2, 60] }
};
function pickFor(slot, prof, usedIds, k) {
  const [pattern, g] = slot, used = useCount(), lvl = LVL[prof.level] || 2;
  const prefEq = prof.level === 'principiante' ? ['Máquina', 'Cable', 'Mancuerna'] : ['Barra', 'Mancuerna', 'Máquina', 'Cable'];
  const C = db().exercises.filter(x => tag(x).pattern === pattern && (!g || grp(x.muscle) === g) && eqOk(x, prof.place) && LVL[tag(x).level] <= lvl
    && !tag(x).avoid.some(a => (prof.avoid || []).includes(a)) && !usedIds.has(x.id) && !x.custom)
    .map(x => ({ x, s: (used[x.id] || 0) * 2 + (x.howto ? 3 : 0) + Math.max(0, 4 - prefEq.indexOf(x.equip)) * (prefEq.includes(x.equip) ? 1 : 0) - x.name.length / 40 }))
    .sort((a, b) => b.s - a.s || a.x.name.localeCompare(b.x.name));
  return C.length ? C[k % Math.min(C.length, 3)].x : null;
}
function generate(prof) {
  const days = SPLITS[prof.days] || SPLITS[3], G = GOALS[prof.goal] || GOALS.hipertrofia, used = new Set(), out = [];
  days.forEach(([name, key], di) => {
    const items = [];
    DAYS[key].forEach((slot, si) => {
      let slots = [slot]; if (prof.focus && si === DAYS[key].length - 1 && slot[0] === 'aislamiento') slots = [['aislamiento', prof.focus]];
      const FB = { 'empuje-v': ['empuje-h'], 'empuje-h': ['aislamiento', 'Pecho'], 'tiron-v': ['tiron-h'], 'tiron-h': ['tiron-v'], rodilla: ['cadera'], cadera: ['rodilla'] };
      const e = pickFor(slots[0], prof, used, di + si) || (FB[slots[0][0]] && pickFor(FB[slots[0][0]], prof, used, di + si)); if (!e) return; used.add(e.id);
      const iso = ['aislamiento', 'core'].includes(slot[0]), [n, reps, rir, rest] = iso ? G.i : G.c;
      const N = Math.max(2, n - (prof.level === 'principiante' ? 1 : 0));
      items.push({ exId: e.id, rest, target: { reps, rir: String(rir), rpe: '' }, cue: '', ss: '', sets: [...Array(!iso && si === 0 ? 2 : 0)].map(() => ({ type: 'W', kg: '', reps: '' })).concat([...Array(N)].map(() => ({ type: 'N', kg: '', reps: '' }))) });
    });
    const fit = fitTime(items, prof.min || 60);
    out.push({ id: A.uid(), name: `Día ${di + 1} · ${name}`, folder: '', items: fit.items, notes: `${G.label}. Sube el peso cuando hagas el máximo del rango con el RIR indicado.` });
  });
  return out;
}
let plan = null, prof = null;
X.nav.plan = 'rutinas';
X.routes.plan = async () => {
  A.setHeader('Crear plan', '#/rutinas');
  const D = db(); prof = prof || Object.assign({ goal: 'hipertrofia', level: 'intermedio', days: 3, min: 60, place: 'gimnasio', avoid: D.settings.avoid || [], focus: '', forUser: '' }, D.settings.plan || {});
  let users = [];
  if (A.isTrainer()) { try { users = (await A.api('/trainer/users')).users.filter(u => u.assigned); } catch (e) {} }
  const sel = (id, opts, v) => `<select id="${id}">${opts.map(([k, l]) => `<option value="${esc(k)}" ${String(v) === String(k) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  let h = `<div class="card"><h3>Cuestionario</h3><div class="sm mut" style="margin-bottom:10px">Con tus respuestas se monta un plan con ejercicios de la biblioteca y se revisa automáticamente (volumen por músculo, equilibrio y tiempo).</div>
    <div class="grid2"><label class="sm mut">Objetivo${sel('qg', Object.entries(GOALS).map(([k, v]) => [k, v.label]), prof.goal)}</label>
    <label class="sm mut">Nivel${sel('ql', [['principiante', 'Principiante'], ['intermedio', 'Intermedio'], ['avanzado', 'Avanzado']], prof.level)}</label>
    <label class="sm mut">Días por semana${sel('qd', [2, 3, 4, 5, 6].map(n => [n, n + ' días']), prof.days)}</label>
    <label class="sm mut">Minutos por sesión${sel('qm', [30, 45, 60, 75, 90].map(n => [n, n + ' min']), prof.min)}</label>
    <label class="sm mut">Dónde entrenas${sel('qp', Object.entries(PLACES).map(([k, v]) => [k, v.label]), prof.place)}</label>
    <label class="sm mut">Músculo a priorizar${sel('qf', [['', 'Ninguno']].concat(MAJOR.map(m => [m, m])), prof.focus)}</label></div>
    <div class="sm mut" style="margin-top:10px">Molestias o lesiones (se evitan los ejercicios de riesgo)</div><div style="margin-top:4px">${Object.entries(INJ).map(([k, l]) => `<label class="chip ${prof.avoid.includes(k) ? 'on' : ''}" style="cursor:pointer"><input type="checkbox" data-inj="${k}" ${prof.avoid.includes(k) ? 'checked' : ''} style="display:none">${l}</label>`).join('')}</div>
    ${users.length ? `<label class="sm mut" style="display:block;margin-top:10px">Para quién${sel('qu', [['', 'Para mí']].concat(users.map(u => [u.id, u.name])), prof.forUser)}</label>` : ''}
    <button class="btn btn-p btn-w" data-a="planGen" style="margin-top:12px">Generar plan</button></div>`;
  if (plan) {
    h += `<div class="card"><h3>Revisión automática</h3>${valHtml(validate(plan, prof))}<div class="xs mut" style="margin-top:8px">Series por semana: ${Object.entries(muscleSets(plan)).filter(([m]) => MAJOR.includes(m)).map(([m, n]) => esc(m) + ' ' + A.fmtN(n)).join(' · ')}</div></div>`;
    plan.forEach((r, ri) => { h += `<div class="card"><div class="row"><h3 class="sp" style="margin:0">${esc(r.name)}</h3><span class="xs mut">≈ ${estMin(r)} min</span></div>
      ${r.items.map((i, ii) => `<div class="row sm" style="margin-top:6px">${A.thumb(A.exById(i.exId))}<div class="sp"><div class="b">${esc(A.exName(i.exId))}</div><div class="xs mut">${i.sets.filter(s => s.type === 'W').length ? i.sets.filter(s => s.type === 'W').length + 'C + ' : ''}${i.sets.filter(s => s.type !== 'W').length}×${esc(i.target.reps)} · RIR ${esc(i.target.rir)} · ${A.restTxt(i.rest)}</div></div><button class="ib" data-a="planSwap" data-r="${ri}" data-i="${ii}" title="Cambiar"><i class="ic ic-swap"></i></button></div>`).join('')}</div>`; });
    h += `<button class="btn btn-p btn-w" data-a="planSave">Guardar plan ${prof.forUser ? 'para ' + esc((users.find(u => u.id === prof.forUser) || {}).name || 'el usuario') : 'en mis rutinas'}</button>`;
  }
  A.view.innerHTML = h;
};
document.addEventListener('change', e => { const el = e.target; if (el.dataset.inj == null || !prof) return; const k = el.dataset.inj; prof.avoid = el.checked ? [...new Set(prof.avoid.concat(k))] : prof.avoid.filter(x => x !== k); el.parentNode.classList.toggle('on', el.checked); });
const readProf = () => { const v = id => { const el = $('#' + id, A.view); return el ? el.value : ''; }; Object.assign(prof, { goal: v('qg'), level: v('ql'), days: +v('qd'), min: +v('qm'), place: v('qp'), focus: v('qf'), forUser: v('qu') }); };
X.actions.planGen = () => { readProf(); const D = db(); if (!prof.forUser) { D.settings.plan = Object.assign({}, prof, { forUser: '' }); D.settings.avoid = prof.avoid; A.save(); } plan = generate(prof); A.route(); };
X.actions.planSwap = d => { const it = plan[+d.r].items[+d.i]; pickAlt(it.exId, id => { it.exId = id; A.route(); }, { place: prof.place, avoid: prof.avoid }); };
X.actions.planSave = async () => {
  const D = db(), name = ((await A.askText('Nombre del plan', 'Plan ' + GOALS[prof.goal].label.toLowerCase())) || '').trim(); if (!name) return;
  plan.forEach(r => { r.folder = name; if (prof.forUser) r.forUser = prof.forUser; D.routines.push(r); });
  if (!prof.forUser && !D.folders.includes(name)) D.folders.push(name);
  A.save(); const fu = prof.forUser; plan = null; A.toast('Plan guardado'); A.go(fu ? '#/cliente/' + fu : '#/rutinas');
};

A.Programa = { tag, alternatives, validate, muscleSets, fitTime, adaptPlace, generate, estMin, PLACES, PAT, INJ, grp, MAJOR };
})();
