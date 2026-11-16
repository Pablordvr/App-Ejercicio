/* Entreno — app principal (vanilla JS, datos en localStorage) */
(function () {
'use strict';
const KEY = 'entreno-db', AKEY = 'entreno-active';
const $ = (s, el = document) => el.querySelector(s);
/* Extensiones: los módulos (programa.js, seguimiento.js, progreso.js) se enganchan aquí */
// onBoot: una vez al cargar la app · onLogin: cada vez que entra una cuenta · onLogout: al salir (para vaciar lo que cada módulo guarda en memoria)
const EXT = { routes: {}, nav: {}, actions: {}, hooks: {}, exMenu: {}, onFinish: [], onFinishAsk: [], onStart: [], onBoot: [], onLogin: [], onLogout: [] };
const on = (n, f) => { (EXT.hooks[n] = EXT.hooks[n] || []).push(f); };
const fire = L => L.forEach(f => { try { f(); } catch (e) { console.error(e); } });
const hook = (n, ...a) => (EXT.hooks[n] || []).map(f => { try { return f(...a) || ''; } catch (e) { console.error(e); return ''; } }).join('');
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-3);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = v => { const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? 0 : n; };
const fmtN = n => (Math.round(n * 10) / 10).toLocaleString('es-ES');
const DAY = 864e5;
/* Unidades: todo se guarda en kg; se muestra y se escribe en la unidad elegida */
const LB = 2.20462262;
const isLb = () => !!(db && db.settings && db.settings.unit === 'lb');
const U = () => isLb() ? 'lb' : 'kg';
const toU = kg => isLb() ? num(kg) * LB : num(kg);
const fromU = v => isLb() ? num(v) / LB : num(v);
const fW = kg => fmtN(toU(kg)) + ' ' + U();
const inU = kg => kg === '' || kg == null ? '' : String(Math.round(toU(kg) * 100) / 100);
/* Tipos de serie */
const STYPES = [['N', 'Normal', 'Serie efectiva'], ['W', 'Calentamiento', 'No cuenta para el volumen'], ['F', 'Al fallo', ''], ['D', 'Drop set', 'Bajas peso y sigues'], ['R', 'Rest-pause', 'Pausa corta y más reps'], ['M', 'Myo-reps', 'Activación + miniseries']];
const effTxt = s => s.rir !== '' && s.rir != null ? 'RIR ' + s.rir : (s.rpe ? 'RPE ' + s.rpe : '');

/* ---------- Ejercicios semilla ---------- */
// [nombre, músculo, secundarios, equipamiento, perfil, indicaciones]
const SEED_EX = [
 ['Press de Banca Inclinado (Mancuerna)','Pecho','Hombros, Tríceps','Mancuerna','hpress','Banco a 30-45°. Escápulas juntas, baja controlado hasta la altura del pecho y empuja sin chocar las mancuernas.'],
 ['Remo Iso-Lateral','Espalda','Bíceps','Máquina','pull','Pecho apoyado, tira con los codos hacia atrás y aprieta la espalda. Estira del todo sin perder la postura.'],
 ['Press de Banca (Barra)','Pecho','Tríceps, Hombros','Barra','hpress','Pies firmes, escápulas retraídas, baja la barra al esternón con codos a ~45° y extiende del todo.'],
 ['Jalón al Pecho (Cable)','Espalda','Bíceps','Cable','pull','Pecho arriba, tira la barra hacia la parte alta del pecho llevando los codos abajo. Sin balancear el tronco.'],
 ['Elevación Lateral a un Brazo (Cable)','Hombros','','Cable','lateral','Codo ligeramente flexionado, sube el brazo hasta la altura del hombro sin encoger el trapecio.'],
 ['Jalón de Tríceps en Polea','Tríceps','','Cable','ext','Codos pegados al cuerpo y quietos. Extiende del todo y vuelve despacio.'],
 ['Curl de Bíceps Inclinado (Mancuerna)','Bíceps','Antebrazos','Mancuerna','curl','Banco inclinado, brazos colgando detrás del cuerpo. Sube sin adelantar el codo y baja hasta estirar.'],
 ['Press Pallof con cable','Abdominales','Oblicuos','Cable','generic','De lado a la polea, empuja el agarre al frente y aguanta sin dejar que el tronco gire.'],
 ['Press de Hombros (Mancuerna)','Hombros','Tríceps','Mancuerna','vpress','Sentado con la espalda apoyada, baja hasta la altura de las orejas y empuja arriba sin arquear la zona lumbar.'],
 ['Remo Sentado con Cable - Agarre Abierto','Espalda','Bíceps, Hombros','Cable','pull','Agarre ancho, tronco quieto, tira hacia el abdomen alto con los codos abiertos.'],
 ['Press de Banca (Mancuerna)','Pecho','Tríceps, Hombros','Mancuerna','hpress','Escápulas juntas, baja con control hasta notar estiramiento y empuja arriba.'],
 ['Aperturas (Máquina)','Pecho','Hombros','Máquina','generic','Codos ligeramente flexionados, junta los brazos apretando el pecho y abre controlado.'],
 ['Face Pull Sentado','Hombros','Espalda','Cable','pull','Cuerda a la altura de la cara, tira separando las manos y llevando los codos atrás y arriba.'],
 ['Curl Martillo (Mancuerna)','Bíceps','Antebrazos','Mancuerna','curl','Agarre neutro, codos pegados, sube sin balancear.'],
 ['Jalón de tríceps con cuerda','Tríceps','','Cable','ext','Codos fijos, extiende y separa la cuerda abajo.'],
 ['Sentadilla Hack (Máquina)','Cuádriceps','Glúteos','Máquina','squat','Espalda pegada al respaldo, baja hasta al menos 90° de rodilla sin despegar talones.'],
 ['Peso Muerto (Barra)','Espalda baja','Glúteos, Isquiotibiales','Barra','hinge','Barra pegada a las piernas, espalda neutra, empuja el suelo y bloquea cadera arriba.'],
 ['Press de Piernas','Cuádriceps','Glúteos','Máquina','squat','Baja hasta ~90° de rodilla sin que la cadera se despegue del respaldo. No bloquees las rodillas de golpe.'],
 ['Curl de Piernas Acostado (Máquina)','Isquiotibiales','','Máquina','generic','Cadera pegada al banco, flexiona del todo y baja controlado.'],
 ['Extensión de Pierna','Cuádriceps','','Máquina','generic','Extiende del todo, aguanta 1 s arriba y baja controlado.'],
 ['Abdominal Corto con Cable','Abdominales','','Cable','generic','De rodillas, flexiona el tronco llevando el pecho hacia la cadera sin tirar con los brazos.'],
 ['Sentadilla (Barra)','Cuádriceps','Glúteos, Espalda baja','Barra','squat','Pies a la anchura de hombros, rodillas en la línea de los pies, baja por debajo de paralelo con el pecho arriba.'],
 ['Peso Muerto Rumano (Barra)','Isquiotibiales','Glúteos, Espalda baja','Barra','hinge','Rodillas semiflexionadas, lleva la cadera atrás con la barra pegada a las piernas y espalda neutra.'],
 ['Dominadas','Espalda','Bíceps','Peso corporal','pull','Desde brazos estirados, sube hasta pasar la barbilla sin balanceo.'],
 ['Fondos','Tríceps','Pecho, Hombros','Peso corporal','hpress','Baja hasta ~90° de codo con el tronco ligeramente inclinado y sube del todo.'],
 ['Hip Thrust (Barra)','Glúteos','Isquiotibiales','Barra','hinge','Espalda alta en el banco, empuja con los talones y bloquea la cadera arriba sin arquear la zona lumbar.'],
 ['Zancadas (Mancuerna)','Cuádriceps','Glúteos','Mancuerna','squat','Paso largo, baja hasta que la rodilla de atrás casi toque el suelo con el tronco recto.'],
 ['Press Militar (Barra)','Hombros','Tríceps','Barra','vpress','De pie, glúteos y abdomen apretados, empuja la barra en línea recta sobre la cabeza.'],
 ['Curl de Bíceps (Barra)','Bíceps','Antebrazos','Barra','curl','Codos pegados al cuerpo, sube sin balancear y baja hasta estirar.'],
 ['Elevación de Gemelos de Pie','Gemelos','','Máquina','generic','Baja el talón hasta estirar y sube al máximo, con pausa arriba.'],
 ['Plancha','Abdominales','','Peso corporal','generic','Cuerpo recto de cabeza a talones, abdomen y glúteos apretados.'],
 ['Remo con Barra','Espalda','Bíceps, Espalda baja','Barra','pull','Tronco inclinado ~45°, espalda neutra, tira la barra hacia el ombligo.'],
 ['Press de Pecho (Máquina)','Pecho','Tríceps','Máquina','hpress','Espalda pegada al respaldo, empuja hasta casi bloquear y vuelve controlado.'],
 ['Elevación Lateral (Mancuerna)','Hombros','','Mancuerna','lateral','Sube los brazos hasta la altura de los hombros sin balanceo.'],
 ['Press Francés (Barra Z)','Tríceps','','Barra','ext','Tumbado, codos apuntando al techo y quietos, baja la barra a la frente y extiende.'],
 ['Pájaros (Mancuerna)','Hombros','Espalda','Mancuerna','lateral','Tronco inclinado, abre los brazos llevando los codos atrás.'],
 ['Jalón Agarre Estrecho (Cable)','Espalda','Bíceps','Cable','pull','Tira hacia el pecho con codos pegados, sin balancear.'],
 ['Pull Over con Cable','Espalda','','Cable','generic','Brazos casi estirados, lleva la barra hacia los muslos con la espalda.'],
 ['Sentadilla Búlgara (Mancuerna)','Cuádriceps','Glúteos','Mancuerna','squat','Pie trasero en el banco, baja vertical hasta ~90° de rodilla delantera.'],
 ['Curl Femoral Sentado (Máquina)','Isquiotibiales','','Máquina','generic','Flexiona del todo y vuelve despacio.'],
 ['Abducción de Cadera (Máquina)','Glúteos','','Máquina','generic','Abre las piernas controlado y aguanta un segundo.'],
 ['Encogimientos (Mancuerna)','Trapecio','','Mancuerna','generic','Sube los hombros hacia las orejas sin girarlos.'],
 ['Elevaciones de Piernas Colgado','Abdominales','','Peso corporal','generic','Sube las piernas sin balanceo, controlando la bajada.'],
 ['Cinta de Correr','Cardio','','Máquina','generic',''],
 ['Bicicleta Estática','Cardio','','Máquina','generic','']
];
const MUSCLES = ['Abdominales','Abductores','Aductores','Antebrazos','Bíceps','Cardio','Cuádriceps','Cuello','Cuerpo Entero','Dorsales','Espalda Baja','Espalda Superior','Glúteos','Hombros','Isquiotibiales','Pantorrillas','Pecho','Trapecio','Tríceps','Otro'];
const EQUIP = ['Ninguno','Barra','Mancuerna','Pesa rusa','Máquina','Cable','Disco','Banda','Suspensión','Otro'];
/* Equipamiento y perfil de técnica deducidos del nombre (biblioteca de Hevy) */
function guessEquip(n, m) {
  const s = n.toLowerCase();
  if (/banda/.test(s)) return 'Banda';
  if (/suspensión/.test(s)) return 'Suspensión';
  if (/pesa rusa/.test(s)) return 'Pesa rusa';
  if (/máquina|maquina|smith|multipower|pec deck|prensa|press de piernas|extensión de pierna|curl de pierna sentado|sentadilla hack\b|cinta|elíptica|escaladora|bicicleta reclinada|máquina de/.test(s)) return 'Máquina';
  if (/mancuerna/.test(s)) return 'Mancuerna';
  if (/\(barra|barra\)|barra ez|barra trap|con barra|landmine|remo en t\b|thruster \(barra|press bajo la barra/.test(s)) return 'Barra';
  if (/cable|polea|cuerda\)|con cuerda|triceps cuerda|cables cruzados|pallof|face pull|tirón a la cara|jalón al pecho|jalón de tríceps|jalón con cuerda|biceps cable|remo sentado con/.test(s)) return 'Cable';
  if (/disco/.test(s)) return 'Disco';
  if (m === 'Cardio') return 'Otro';
  return 'Ninguno';
}
function guessProfile(n, m) {
  const s = n.toLowerCase();
  if (/tríceps|triceps|press francés|press jm|fondo de tríceps|fondos en banco/.test(s)) return 'ext';
  if (/curl/.test(s) && (m === 'Bíceps' || m === 'Antebrazos')) return 'curl';
  if (/elevación lateral|elevación frontal|vuelos posteriores|elevación en y|aperturas con banda/.test(s)) return 'lateral';
  if (/sentadilla|press de piernas|zancada|subida al cajón|press a una pierna|extensiones a una pierna/.test(s)) return 'squat';
  if (/peso muerto|buenos días|empuje de cadera|puente de glúteos|puente parcial|swing|hiperextensión/.test(s)) return 'hinge';
  if (/press de hombros|press militar|arnold|landmine press|empuje de fuerza/.test(s)) return 'vpress';
  if (/press de banca|press de pecho|press en el suelo|press de suelo|fondos|flexión|flexiones|press hexagonal|press con disco/.test(s)) return 'hpress';
  if (/remo|jalón|dominada|face pull|tirón a la cara|pullover|tracción/.test(s)) return 'pull';
  return 'generic';
}
function buildLibrary() {
  const extra = {}; SEED_EX.forEach(e => extra[e[0]] = e);
  return (window.HEVY_EX || []).map(({ name, muscle }) => {
    const x = extra[name];
    return { id: uid(), name, muscle, secondary: x ? x[2] : '', equip: guessEquip(name, muscle), profile: x ? x[4] : guessProfile(name, muscle), howto: x ? x[5] : '', custom: false };
  });
}
const MEAS = ['Peso corporal','% Grasa','Cintura','Pecho','Brazo','Muslo'];
const MEAS_U0 = { 'Peso corporal': 'kg', '% Grasa': '%', 'Cintura': 'cm', 'Pecho': 'cm', 'Brazo': 'cm', 'Muslo': 'cm' };
const MEAS_U = new Proxy(MEAS_U0, { get: (o, k) => k === 'Peso corporal' ? U() : o[k] });
const mV = (t, v) => t === 'Peso corporal' ? toU(v) : num(v);

function seed() {
  const exercises = buildLibrary();
  const byN = n => exercises.find(e => e.name === n).id;
  const S = (spec) => spec.map(s => { const w = s[0] === 'W'; const p = (w ? s.slice(1) : s).split('x'); return { type: w ? 'W' : 'N', kg: p[0] ? num(p[0]) : '', reps: p[1] ? num(p[1]) : '' }; });
  const def = () => [{ type: 'N', kg: '', reps: 10 }, { type: 'N', kg: '', reps: 10 }, { type: 'N', kg: '', reps: 10 }];
  const it = (n, spec) => ({ exId: byN(n), rest: 90, sets: spec ? S(spec) : def() });
  const routines = [
    { id: uid(), name: 'Torso A', folder: '', items: [
      it('Press de Banca Inclinado (Mancuerna)', ['W14x10','W18x8','22x10','22x10','22x10','22x10']),
      it('Remo Iso-Lateral', ['W10x10','W20x10','35x10','35x10','35x10','35x10']),
      it('Press de Banca (Barra)', ['W30x10','40x12','50x12','50x10']),
      it('Jalón al Pecho (Cable)', ['55x12','55x10','55x8']),
      it('Elevación Lateral a un Brazo (Cable)', ['2.5x20','2.5x20','5x12','5x9']),
      it('Jalón de Tríceps en Polea'), it('Curl de Bíceps Inclinado (Mancuerna)'), it('Press Pallof con cable')] },
    { id: uid(), name: 'Torso B', folder: '', items: ['Press de Hombros (Mancuerna)','Remo Sentado con Cable - Agarre Abierto','Press de Banca (Mancuerna)','Jalón al Pecho (Cable)','Aperturas (Máquina)','Face Pull Sentado','Curl Martillo (Mancuerna)','Jalón de tríceps con cuerda'].map(n => it(n)) },
    { id: uid(), name: 'Pierna', folder: '', items: ['Sentadilla Hack (Máquina)','Peso Muerto (Barra)','Press de Piernas','Curl de Piernas Acostado (Máquina)','Extensión de Pierna','Abdominal Corto con Cable'].map(n => it(n)) }
  ];
  return { v: 2, exercises, routines, folders: [], workouts: [], measures: [], analyses: [], settings: { rest: 90 } };
}
/* Pasa una base de datos antigua a la biblioteca completa de Hevy sin perder nada usado */
function migrate(db) {
  if ((db.v || 1) >= 2) return;
  const lib = buildLibrary(), byName = {};
  db.exercises.forEach(e => byName[e.name] = e);
  lib.forEach(l => {
    const e = byName[l.name];
    if (e && !e.custom) { e.muscle = l.muscle; e.equip = l.equip; if (!e.howto) e.howto = l.howto; if (!e.profile || e.profile === 'generic') e.profile = l.profile; }
    else if (!e) db.exercises.push(l);
  });
  const hevy = new Set(lib.map(l => l.name)), used = new Set();
  db.routines.forEach(r => r.items.forEach(i => used.add(i.exId)));
  db.workouts.forEach(w => w.items.forEach(i => used.add(i.exId)));
  (db.analyses || []).forEach(a => used.add(a.exId));
  db.exercises = db.exercises.filter(e => e.custom || hevy.has(e.name) || used.has(e.id));
  db.exercises.forEach(e => { if (!e.custom && !hevy.has(e.name)) e.custom = true; });
  db.v = 2;
}

/* ---------- Persistencia ---------- */
let db;
function normDb(d) {
  if (!d || !d.exercises) d = seed();
  ['routines','workouts','measures','analyses','folders','cardio','pending'].forEach(k => d[k] = d[k] || []);
  if (!d.sinMuedra) { d.routines.forEach(r => { if (r.folder === 'Muedra') r.folder = ''; }); d.folders = d.folders.filter(f => f !== 'Muedra'); d.sinMuedra = 1; }
  migrate(d);
  d.settings = Object.assign({ rest: 90 }, d.settings || {});
  return d;
}
try { db = JSON.parse(localStorage.getItem(KEY)); } catch (e) { db = null; }
db = normDb(db);
/* Versión web (como hevy.com) o versión móvil (como la app de Hevy) */
const isMobile = () => !!(window.matchMedia('(display-mode: standalone)').matches || navigator.standalone || window.innerWidth < 768);
let MOBILE = isMobile();
const applyMode = () => { document.body.classList.toggle('m', MOBILE); document.body.classList.toggle('w', !MOBILE); };
applyMode();
window.addEventListener('resize', () => { const m = isMobile(); if (m !== MOBILE) { MOBILE = m; applyMode(); route(); } });
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(db)); }
  catch (e) { toast('No hay espacio para guardar. Exporta una copia y borra análisis antiguos.'); }
  if (API.user) { localStorage.setItem('entreno-dirty', '1'); clearTimeout(syncT); syncT = setTimeout(pushData, 1200); }
}
/* ---------- Cuentas y sincronización ---------- */
const API = { token: localStorage.getItem('entreno-token'), user: null, trainers: [] };
try { API.user = JSON.parse(localStorage.getItem('entreno-user')); } catch (e) { API.user = null; }
if (!API.token) API.user = null;
let syncT = null, pushing = false, lastTR = 0, extBooted = false;
async function api(p, o = {}) {
  let r;
  try { r = await fetch('/api' + p, { method: o.method || 'GET', headers: Object.assign({ 'Content-Type': 'application/json' }, API.token ? { Authorization: 'Bearer ' + API.token } : {}), body: o.body ? JSON.stringify(o.body) : undefined }); }
  catch (e) { const err = new Error('Sin conexión con el servidor'); err.offline = true; throw err; }
  let j = {}; try { j = await r.json(); } catch (e) {}
  if (r.status === 401 && API.token && !o.auth) { logoutLocal(); throw new Error(j.error || 'Sesión caducada'); }
  if (!r.ok) throw new Error(j.error || 'Error ' + r.status);
  return j;
}
const cleanDb = () => Object.assign({}, db, { routines: db.routines.filter(r => !r.remote) });
async function pushData() {
  if (!API.user) return;
  if (pushing) { clearTimeout(syncT); syncT = setTimeout(pushData, 1500); return; }
  pushing = true;
  try { await api('/data', { method: 'PUT', body: { data: cleanDb() } }); localStorage.removeItem('entreno-dirty'); }
  catch (e) { if (API.user) { clearTimeout(syncT); syncT = setTimeout(pushData, 15000); } }
  pushing = false;
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && localStorage.getItem('entreno-dirty') && API.user) { clearTimeout(syncT); pushData(); } });
function logoutLocal() {
  API.token = null; API.user = null; API.trainers = [];
  localStorage.removeItem('entreno-token'); localStorage.removeItem('entreno-user');
  fire(EXT.onLogout);
  renderAuth();
}
function exByName(name, muscle, equip) {
  let e = db.exercises.find(x => x.name === name);
  if (!e) { e = { id: uid(), name, muscle: muscle || 'Otros', equip: equip || 'Otro', custom: true, howto: '', profile: 'generic' }; db.exercises.push(e); }
  return e.id;
}
async function loadTrainerRoutines() {
  if (!API.user) return;
  let r; try { r = await api('/my-routines'); } catch (e) { return; }
  lastTR = Date.now();
  const n0 = db.exercises.length;
  const own = db.routines.filter(x => !x.remote), remote = [];
  r.trainers.forEach(t => t.routines.forEach(x => remote.push({ id: 't_' + x.id, name: x.name, notes: x.notes || '', folder: 'De ' + t.trainerName, remote: true, trainer: t.trainerName,
    items: x.items.map(i => Object.assign({}, i, { exId: exByName(i.exName, i.exMuscle, i.exEquip), exName: undefined, exMuscle: undefined, exEquip: undefined })) })));
  db.routines = own.concat(remote);
  if (db.exercises.length !== n0) save(); else { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} }
}
const meName = () => (API.user && API.user.name) || 'Yo';
const isTrainer = () => !!(API.user && API.user.role === 'trainer');
function applyUser() {
  document.body.classList.remove('auth');
  document.querySelectorAll('.navT').forEach(a => a.style.display = isTrainer() ? '' : 'none');
  const me = document.querySelector('#side a.me'); if (me) me.innerHTML = '<span class="i"><i class="ic ic-user"></i></span>' + esc(meName());
}
async function boot() {
  if (!API.token) return renderAuth();
  try { const me = await api('/me'); API.user = me.user; API.trainers = me.trainers; localStorage.setItem('entreno-user', JSON.stringify(me.user)); }
  catch (e) { if (!API.token || !e.offline) return renderAuth(); }
  if (!API.user) return renderAuth();
  const owner = localStorage.getItem('entreno-owner');
  if (owner && owner !== API.user.id) { db = normDb(null); active = null; saveActive(); localStorage.removeItem('entreno-dirty'); }
  try {
    const r = await api('/data');
    const dirty = owner === API.user.id && localStorage.getItem('entreno-dirty');
    if (r.data && !dirty) db = normDb(r.data);
    else { if (!r.data && !API.user.admin && owner !== API.user.id) { db = normDb(null); db.routines = []; db.folders = []; } await pushData(); }
  } catch (e) {}
  localStorage.setItem('entreno-owner', API.user.id);
  try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {}
  await loadTrainerRoutines();
  applyUser(); route();
  if (!extBooted) { extBooted = true; fire(EXT.onBoot); }
  fire(EXT.onLogin);
}
let authReg = null; // null = lo decide la pantalla; true/false = lo ha elegido la persona
async function renderAuth() {
  document.body.classList.add('auth');
  const [path, qs] = (location.hash || '').slice(1).split('?');
  const code = path === '/registro' ? new URLSearchParams(qs || '').get('code') : null;
  let first = false, open = false, role = null, err = '';
  try { const st = await api('/status'); first = !st.hasUsers; open = !!st.open; } catch (e) { err = e.message; }
  if (code) { try { role = (await api('/invite-info?code=' + encodeURIComponent(code))).role; } catch (e) { err = e.message; } }
  // Con un solo link: el registro está abierto y desde la misma pantalla se puede crear cuenta
  if (authReg === null && open && !code && path === '/registro') authReg = true;
  const reg = first || !!role || (open && authReg === true);
  const roleTxt = first ? 'Crea la cuenta de administrador' : role === 'trainer' ? 'Te han invitado como entrenador' : role ? 'Te han invitado a Entreno' : '';
  view.innerHTML = `<div class="authbox"><div class="logo" style="margin-bottom:6px">ENTRENO</div>
    <h2 style="margin:0 0 4px">${reg ? 'Crear cuenta' : 'Iniciar sesión'}</h2>${roleTxt ? `<div class="sm mut" style="margin-bottom:12px">${roleTxt}</div>` : ''}
    <form id="authf">${reg ? '<label class="sm mut">Nombre</label><input name="name" autocomplete="name" required>' : ''}
    <label class="sm mut">Email</label><input name="email" type="email" autocomplete="email" required>
    <label class="sm mut">Contraseña</label><input name="pass" type="password" autocomplete="${reg ? 'new-password' : 'current-password'}" ${reg ? 'minlength="8"' : ''} required>
    <div class="sm" id="autherr" style="color:var(--bad);min-height:18px;margin:8px 0">${esc(err)}</div>
    <button class="btn btn-p btn-w" type="submit">${reg ? 'Crear cuenta' : 'Entrar'}</button></form>
    ${first ? '' : !reg
      ? `<div class="sm mut" style="margin-top:16px">¿No tienes cuenta? ${open ? '<a href="#" data-a="authReg">Crear una</a>' : 'Pide un link de invitación.'}</div>`
      : `<div class="sm mut" style="margin-top:16px">¿Ya tienes cuenta? <a href="#" data-a="authLogin">Entrar</a></div>`}</div>`;
  view.querySelectorAll('[data-a=authReg],[data-a=authLogin]').forEach(a => a.onclick = ev => { ev.preventDefault(); authReg = a.dataset.a === 'authReg'; renderAuth(); });
  $('#authf').onsubmit = async ev => {
    ev.preventDefault();
    const f = Object.fromEntries(new FormData(ev.target)); const btn = ev.target.querySelector('button'); btn.disabled = true;
    try {
      const r = await api(reg ? '/register' : '/login', { method: 'POST', auth: true, body: Object.assign(f, { code }) });
      API.token = r.token; API.user = r.user; localStorage.setItem('entreno-token', r.token); localStorage.setItem('entreno-user', JSON.stringify(r.user));
      authReg = null;
      if (location.hash.startsWith('#/registro')) history.replaceState(null, '', '#/inicio');
      boot();
    } catch (e) { $('#autherr').textContent = e.message; btn.disabled = false; }
  };
}
let active = null;
try { active = JSON.parse(localStorage.getItem(AKEY)); } catch (e) { active = null; }
const saveActive = () => active ? localStorage.setItem(AKEY, JSON.stringify(active)) : localStorage.removeItem(AKEY);
try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {}

const exById = id => db.exercises.find(e => e.id === id);
const thumb = (e, big) => { if (!e) return '<div class="av">?</div>'; const u = window.exImgUrl && window.exImgUrl(e.name); const st = big ? ' style="width:64px;height:64px"' : ''; return u ? `<img class="av avi"${st} loading="lazy" alt="${esc(e.name[0])}" src="${u}" data-fb="1">` : `<div class="av"${st}>${esc(e.name[0])}</div>`; };
const exName = id => (exById(id) || { name: 'Ejercicio borrado' }).name;

/* ---------- Utilidades ---------- */
function toast(msg) {
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), 2200);
}
const go = h => { if ((location.hash || '#/inicio') === h) route(); else location.hash = h; }; // si ya estás ahí, repinta
const dur = ms => { const m = Math.round(ms / 6e4); return m >= 60 ? Math.floor(m / 60) + 'h ' + (m % 60) + 'min' : m + 'min'; };
const clock = s => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), ss = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(ss).padStart(2, '0'); };
const fdate = t => new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
const fdt = t => new Date(t).toLocaleString('es-ES', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const e1rm = (kg, reps) => reps > 0 && kg > 0 ? (reps === 1 ? kg : kg * (1 + reps / 30)) : 0;
const isDone = s => s.done !== false;
function wVolume(w) { let v = 0; w.items.forEach(i => i.sets.forEach(s => { if (isDone(s) && s.type !== 'W') v += num(s.kg) * num(s.reps); })); return v; }
function wReps(w) { let v = 0; w.items.forEach(i => i.sets.forEach(s => { if (isDone(s) && s.type !== 'W') v += num(s.reps); })); return v; }
const sortedW = () => db.workouts.slice().sort((a, b) => b.start - a.start);
function weekStart(t) { const d = new Date(t); d.setHours(0, 0, 0, 0); const wd = (d.getDay() + 6) % 7; return d.getTime() - wd * DAY; }
function download(name, text, type) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: type || 'application/json' }));
  a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
function pickFile(accept, cb) {
  const i = document.createElement('input'); i.type = 'file'; i.accept = accept;
  i.onchange = () => { const f = i.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => cb(r.result, f); r.readAsText(f); };
  i.click();
}

/* ---------- Gráficas SVG ---------- */
function lineChart(pts, opt = {}) {
  if (!pts.length) return '<div class="empty sm">Sin datos todavía</div>';
  const W = 340, H = 150, P = { l: 34, r: 10, t: 10, b: 22 };
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
  let x0 = Math.min(...xs), x1 = Math.max(...xs); if (x0 === x1) { x0 -= DAY; x1 += DAY; }
  let y0 = Math.min(...ys), y1 = Math.max(...ys); const pad = (y1 - y0) * .15 || Math.max(1, y1 * .1); y0 -= pad; y1 += pad;
  if (opt.min != null) y0 = Math.min(y0, opt.min); if (opt.max != null) y1 = Math.max(y1, opt.max);
  const X = x => P.l + (x - x0) / (x1 - x0) * (W - P.l - P.r), Y = y => H - P.b - (y - y0) / (y1 - y0) * (H - P.t - P.b);
  let g = '';
  for (let i = 0; i <= 3; i++) { const v = y0 + (y1 - y0) * i / 3; g += `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="rgba(255,255,255,.08)"/><text x="${P.l - 4}" y="${Y(v) + 3}" text-anchor="end">${fmtN(v)}</text>`; }
  const fx = opt.xfmt || (t => new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }));
  [x0, (x0 + x1) / 2, x1].forEach((t, i) => g += `<text x="${X(t)}" y="${H - 6}" text-anchor="${['start', 'middle', 'end'][i]}">${fx(t)}</text>`);
  const d = pts.map((p, i) => (i ? 'L' : 'M') + X(p.x).toFixed(1) + ' ' + Y(p.y).toFixed(1)).join(' ');
  const dots = pts.length < 60 ? pts.map(p => `<circle cx="${X(p.x)}" cy="${Y(p.y)}" r="3" fill="${opt.color || '#D7FF3A'}"/>`).join('') : '';
  const marks = (opt.marks || []).map(m => `<line x1="${X(m)}" x2="${X(m)}" y1="${P.t}" y2="${H - P.b}" stroke="#f5a623" stroke-dasharray="3 3"/>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" width="100%">${g}${marks}<path d="${d}" fill="none" stroke="${opt.color || '#D7FF3A'}" stroke-width="2"/>${dots}</svg>`;
}
function barChart(bars) {
  const W = 340, H = 150, P = { l: 34, r: 6, t: 10, b: 22 };
  const max = Math.max(1, ...bars.map(b => b.v));
  const bw = (W - P.l - P.r) / bars.length;
  let g = '';
  for (let i = 0; i <= 3; i++) { const v = max * i / 3, y = H - P.b - v / max * (H - P.t - P.b); g += `<line x1="${P.l}" x2="${W - P.r}" y1="${y}" y2="${y}" stroke="rgba(255,255,255,.08)"/><text x="${P.l - 4}" y="${y + 3}" text-anchor="end">${fmtN(v)}</text>`; }
  bars.forEach((b, i) => {
    const h = b.v / max * (H - P.t - P.b), x = P.l + i * bw + 2;
    g += `<rect x="${x}" y="${H - P.b - h}" width="${bw - 4}" height="${h}" rx="3" fill="#D7FF3A"/>`;
    if (i % 3 === 0 || i === bars.length - 1) g += `<text x="${x + (bw - 4) / 2}" y="${H - 6}" text-anchor="middle">${b.l}</text>`;
  });
  return `<svg viewBox="0 0 ${W} ${H}" width="100%">${g}</svg>`;
}

/* ---------- Cabecera / modal ---------- */
const view = $('#view');
function setHeader(title, back, actions, kick) {
  $('#title').textContent = title; $('#kick').textContent = kick || '';
  const b = $('#back'); b.style.display = back ? '' : 'none'; b.onclick = () => back === true ? history.back() : go(back);
  $('#hact').innerHTML = actions || '';
}
function modal(html) {
  closeModal();
  const m = document.createElement('div'); m.className = 'modal'; m.id = 'modal';
  m.innerHTML = `<div class="box">${html}</div>`;
  m.addEventListener('click', e => { if (e.target === m) closeModal(); });
  document.body.appendChild(m); return m;
}
function closeModal() { const m = $('#modal'); if (m) m.remove(); }

function filterSelects(p, eq = '', mus = '') {
  return `<div class="grid2"><select id="${p}E">${['', ...EQUIP].map(x => `<option value="${esc(x)}" ${x === eq ? 'selected' : ''}>${x || 'Todo el equipamiento'}</option>`).join('')}</select>
    <select id="${p}M">${['', ...MUSCLES].map(x => `<option value="${esc(x)}" ${x === mus ? 'selected' : ''}>${x || 'Todos los músculos'}</option>`).join('')}</select></div>`;
}
/* Configuración al añadir un ejercicio a una rutina (todo opcional) */
const clampRest = v => Math.max(0, Math.min(10000, Math.round(num(v))));
// Descanso para el usuario en minutos: "1:30" = 1 min 30 s, "2" o "1,5" = minutos
const parseMin = v => { v = String(v || '').trim(); if (!v) return 0; if (v.includes(':')) { const [m, x] = v.split(':'); return clampRest(num(m) * 60 + num(x)); } return clampRest(num(v) * 60); };
const fmtMin = s => { s = +s || 0; const m = Math.floor(s / 60), x = s % 60; return m + ':' + String(x).padStart(2, '0'); };
const restTxt = s => +s ? fmtMin(s) + ' min' : 'sin descanso';
function askSetup(exId, cb) {
  const m = modal(`<h2>${esc(exName(exId))}</h2><div class="sm mut" style="margin-bottom:10px">Rellena lo que quieras; lo que dejes vacío se queda vacío.</div>
    <label class="sm" style="display:block;margin-bottom:8px">Escritura rápida<input id="suQ" placeholder="ej. 2w 3x8-10 rir2 90s" autocomplete="off"></label>
    <div class="grid2">
      <label class="sm">Series de calentamiento<input id="suW" inputmode="numeric" placeholder="—"></label>
      <label class="sm">Series efectivas<input id="suN" inputmode="numeric" placeholder="—"></label>
      <label class="sm">Repeticiones (intervalo)<input id="suR" placeholder="ej. 8-12"></label>
      <label class="sm">Descanso entre series (s)<input id="suD" type="number" min="0" max="10000" inputmode="numeric" placeholder="0-10000"></label>
      <label class="sm">RIR<input id="suI" inputmode="decimal" placeholder="—"></label>
      <label class="sm">RPE<input id="suP" inputmode="decimal" placeholder="—"></label>
    </div>
    <label class="sm" style="display:block;margin-top:8px">Indicaciones<textarea id="suC" rows="3" placeholder="Ej. baja en 3 segundos, codos pegados…" style="width:100%;margin-top:4px"></textarea></label>
    <div class="row" style="margin-top:14px"><button class="btn sp" data-x="cancel">Cancelar</button><button class="btn btn-p sp" data-x="ok">Añadir a la rutina</button></div>`);
  setTimeout(() => { const f = $('#suQ', m); if (f) f.focus(); }, 50);
  $('#suQ', m).addEventListener('input', ev => { const q = parseQuick(ev.target.value); [['suW', 'w'], ['suN', 'n'], ['suR', 'reps'], ['suD', 'rest'], ['suI', 'rir'], ['suP', 'rpe']].forEach(([id, k]) => { if (q[k] !== undefined) $('#' + id, m).value = q[k]; }); });
  m.addEventListener('click', e => {
    const x = e.target.closest('[data-x]'); if (!x) return;
    if (x.dataset.x === 'cancel') return closeModal();
    const v = id => $(id, m).value.trim();
    const nW = parseInt(v('#suW')) || 0, nN = parseInt(v('#suN')) || 0;
    const reps = v('#suR').replace(/\s+/g, '').replace(/[–—a]/g, '-');
    const sets = [];
    for (let i = 0; i < nW; i++) sets.push({ type: 'W', kg: '', reps: '' });
    const qk = parseQuick(v('#suQ')).kg;
    for (let i = 0; i < nN; i++) sets.push({ type: 'N', kg: qk ? Math.round(fromU(qk) * 10000) / 10000 : '', reps: '' });
    closeModal();
    cb({ exId, rest: v('#suD') === '' ? '' : clampRest(v('#suD')), target: { reps, rir: v('#suI'), rpe: v('#suP') }, cue: v('#suC'), sets });
  });
}
/* Escritura rápida: "3x8-10 rir2", "2w 4x6 rpe8 120s", "3x12 @20" (peso en la unidad elegida) */
function parseQuick(t) {
  const s = String(t || '').toLowerCase().replace(',', '.'), o = {}; let m;
  if ((m = s.match(/(\d+)\s*w\b/))) o.w = m[1];
  if ((m = s.match(/(\d+)\s*[x×]\s*(\d+(?:\s*-\s*\d+)?)/))) { o.n = m[1]; o.reps = m[2].replace(/\s/g, ''); }
  if ((m = s.match(/rir\s*(\d+(?:\.\d)?)/))) o.rir = m[1];
  if ((m = s.match(/rpe\s*(\d+(?:\.\d)?)/))) o.rpe = m[1];
  if ((m = s.match(/(\d+)\s*(s|seg)\b/))) o.rest = m[1]; else if ((m = s.match(/(\d+(?:\.\d+)?)\s*(min|m)\b/))) o.rest = String(Math.round(+m[1] * 60));
  if ((m = s.match(/@\s*(\d+(?:\.\d+)?)/))) o.kg = m[1];
  return o;
}
/* Diálogos propios (confirm/prompt del navegador se bloquean en apps instaladas) */
function ask(msg, ok = 'Aceptar', danger = false) {
  return new Promise(res => {
    const m = modal(`<div style="font-size:16px;margin:4px 0 16px">${esc(msg)}</div><div class="row"><button class="btn sp" data-q="no">Cancelar</button><button class="btn sp ${danger || /borrar|descartar/i.test(msg) ? 'btn-d' : 'btn-p'}" data-q="yes">${esc(ok)}</button></div>`);
    m.addEventListener('click', e => {
      if (e.target === m) return res(false);
      const b = e.target.closest('[data-q]'); if (!b) return;
      e.stopPropagation(); closeModal(); res(b.dataset.q === 'yes');
    });
  });
}
function askText(msg, val = '') {
  return new Promise(res => {
    const m = modal(`<div style="font-size:16px;margin:4px 0 10px">${esc(msg)}</div><input id="askT" value="${esc(val)}"><div class="row" style="margin-top:14px"><button class="btn sp" data-q="no">Cancelar</button><button class="btn btn-p sp" data-q="yes">Aceptar</button></div>`);
    setTimeout(() => { const i = $('#askT', m); if (i) i.focus(); }, 50);
    m.addEventListener('click', e => {
      if (e.target === m) return res(null);
      const b = e.target.closest('[data-q]'); if (!b) return;
      e.stopPropagation(); const v = $('#askT', m).value; closeModal(); res(b.dataset.q === 'yes' ? v : null);
    });
  });
}
/* Selector de ejercicios */
function openPicker(cb, opts = {}) {
  let q = '', mus = '', eq = '', sel = new Set();
  const multi = !!opts.multi;
  const m = modal(`<div class="row"><h2 class="sp">${multi ? 'Añadir ejercicios' : 'Seleccionar ejercicio'}</h2><button class="btn-s" data-x="new">+ Personalizado</button><button class="ib" data-x="close"><i class="ic ic-x"></i></button></div>
    ${filterSelects('pk')}
    <input id="pkq" placeholder="Buscar ejercicios" style="margin-top:8px">
    <div class="sm mut" style="margin:10px 0 2px" id="pkt"></div>
    <div class="list" id="pkl"></div>
    ${multi ? '<button class="btn btn-p btn-w" data-x="ok" style="position:sticky;bottom:0;margin-top:8px">Añadir</button>' : ''}`);
  const draw = () => {
    const ql = q.toLowerCase();
    const recent = new Set(); sortedW().slice(0, 15).forEach(w => w.items.forEach(i => recent.add(i.exId)));
    const L = db.exercises.filter(e => (!mus || e.muscle === mus) && (!eq || e.equip === eq) && (!ql || e.name.toLowerCase().includes(ql))).sort((a, b) => a.name.localeCompare(b.name, 'es'));
    $('#pkt', m).textContent = ql || mus || eq ? 'Resultados de la búsqueda (' + L.length + ')' : 'Todos los ejercicios (' + L.length + ')';
    $('#pkl', m).innerHTML = L.map(e => `<div class="it" data-id="${esc(e.id)}">${sel.has(e.id) ? '<div class="av"><i class="ic ic-check"></i></div>' : thumb(e)}<div class="sp"><div class="b">${esc(e.name)}</div><div class="sm mut">${esc(e.muscle)}${recent.has(e.id) ? ' · <span class="tag">Reciente</span>' : ''}</div></div></div>`).join('') || '<div class="empty">Nada encontrado</div>';
  };
  draw();
  $('#pkq', m).addEventListener('input', e => { q = e.target.value; draw(); });
  $('#pkE', m).addEventListener('change', e => { eq = e.target.value; draw(); });
  $('#pkM', m).addEventListener('change', e => { mus = e.target.value; draw(); });
  m.addEventListener('click', e => {
    const x = e.target.closest('[data-x]');
    if (x) {
      if (x.dataset.x === 'close') closeModal();
      if (x.dataset.x === 'ok') { closeModal(); cb([...sel]); }
      if (x.dataset.x === 'new') newExercise(ex => { closeModal(); cb(multi ? [ex.id] : ex.id); });
      return;
    }
    const it = e.target.closest('[data-id]'); if (!it) return;
    if (multi) { sel.has(it.dataset.id) ? sel.delete(it.dataset.id) : sel.add(it.dataset.id); draw(); }
    else { closeModal(); cb(it.dataset.id); }
  });
}
function newExercise(cb) {
  const m = modal(`<h2>Ejercicio personalizado</h2>
   <label class="sm mut">Nombre</label><input id="nxn">
   <div class="grid2" style="margin-top:8px"><div><label class="sm mut">Músculo</label><select id="nxm">${MUSCLES.map(x => `<option>${x}</option>`).join('')}</select></div>
   <div><label class="sm mut">Equipamiento</label><select id="nxe">${EQUIP.map(x => `<option>${x}</option>`).join('')}</select></div></div>
   <label class="sm mut" style="display:block;margin-top:8px">Tipo de movimiento (para la IA)</label>
   <select id="nxp"><option value="generic">Otro</option><option value="squat">Sentadilla / prensa</option><option value="hinge">Bisagra (peso muerto, hip thrust)</option><option value="hpress">Press horizontal</option><option value="vpress">Press vertical</option><option value="pull">Tirón (remo, jalón)</option><option value="curl">Curl</option><option value="ext">Extensión de tríceps</option><option value="lateral">Elevación lateral</option></select>
   <label class="sm mut" style="display:block;margin-top:8px">Indicaciones</label><textarea id="nxh"></textarea>
   <div class="row" style="margin-top:10px"><button class="btn sp" data-x="c">Cancelar</button><button class="btn btn-p sp" data-x="s">Guardar</button></div>`);
  m.addEventListener('click', e => {
    const x = e.target.closest('[data-x]'); if (!x) return;
    if (x.dataset.x === 'c') return closeModal();
    const name = $('#nxn', m).value.trim(); if (!name) return toast('Pon un nombre');
    const ex = { id: uid(), name, muscle: $('#nxm', m).value, secondary: '', equip: $('#nxe', m).value, profile: $('#nxp', m).value, howto: $('#nxh', m).value, custom: true };
    db.exercises.push(ex); save(); closeModal(); cb && cb(ex);
  });
}

/* ---------- Entreno activo ---------- */
function lastSetsFor(exId, excludeId, routineId) {
  const W = sortedW().filter(w => w.id !== excludeId && w.items.some(i => i.exId === exId));
  const w = (routineId && W.find(w => w.routineId === routineId)) || W[0];
  return w ? w.items.find(i => i.exId === exId).sets : [];
}
/* Serie anterior equivalente: calentamiento con calentamiento, efectiva con efectiva */
function prevMatch(prev, sets, si) {
  const w = sets[si].type === 'W', k = sets.slice(0, si).filter(x => (x.type === 'W') === w).length;
  return prev.filter(x => (x.type === 'W') === w)[k] || null;
}
// Volumen de las series efectivas (sin calentamiento)
const setsVol = sets => sets.filter(s => s.type !== 'W').reduce((a, s) => a + num(s.kg) * num(s.reps), 0);
const pct = (a, b) => b ? (a - b) / b * 100 : 0;
const diffTxt = (cur, prev) => { const d = cur - prev, p = pct(cur, prev); return `<span style="color:${d > 0 ? 'var(--ok)' : d < 0 ? 'var(--bad)' : 'var(--mut)'}">${d > 0 ? '+' : d < 0 ? '−' : '±'}${fW(Math.abs(d))} (${d > 0 ? '+' : d < 0 ? '−' : ''}${fmtN(Math.abs(p))} %)</span>`; };
function exVolLine(it) {
  const prev = lastSetsFor(it.exId, active.id, active.routineId), pv = setsVol(prev);
  const done = it.sets.filter(s => s.done), cur = setsVol(done), all = it.sets.length && done.length === it.sets.length;
  if (!pv && !cur) return '';
  if (!all) return pv ? `Volumen anterior: ${fW(pv)}` : '';
  return `Volumen: <b>${fW(cur)}</b>` + (pv ? ` · anterior ${fW(pv)} · ${diffTxt(cur, pv)}` : '');
}
const targetLine = t => t ? [t.reps && t.reps + ' reps', t.rir !== '' && t.rir != null && 'RIR ' + t.rir, t.rpe !== '' && t.rpe != null && 'RPE ' + t.rpe].filter(Boolean).join(' · ') : '';
async function startWorkout(name, items, routineId) {
  if (active && !await ask('Ya tienes un entreno en curso. ¿Descartarlo y empezar otro?')) return go('#/entreno');
  let L = items || [];
  for (const f of EXT.onStart) { try { L = f(L, routineId) || L; } catch (e) { console.error(e); } }
  active = { id: uid(), name: name || 'Entreno', start: Date.now(), routineId: routineId || null,
    items: L.map(i => ({ exId: i.exId, rest: i.rest === '' || i.rest == null ? db.settings.rest : i.rest, note: '', cue: i.cue || '', target: i.target ? Object.assign({}, i.target) : null,
      ss: i.ss || '', pend: i.pend || '', sets: i.sets.map(s => ({ type: s.type || 'N', kg: '', reps: '', tkg: s.kg == null ? '' : s.kg, treps: s.reps == null ? '' : s.reps, rir: '', done: false })) })) };
  const rr = routineId && db.routines.find(r => r.id === routineId); if (rr && rr.notes) active.notes = rr.notes;
  const md = todayMood(); if (md.sleep && md.energy) active.mood = { sleep: md.sleep, energy: md.energy };
  saveActive(); go('#/entreno');
}
function pickSetType(cur, cb) {
  const m = modal(`<h2>Tipo de serie</h2><div class="list">${STYPES.map(([k, l, d]) => `<div class="it" data-x="${k}" style="cursor:pointer"><span class="stype ${k}">${k === 'N' ? '1' : k}</span><div class="sp"><div class="b">${l}</div>${d ? `<div class="xs mut">${d}</div>` : ''}</div>${k === cur ? '<i class="ic ic-check"></i>' : ''}</div>`).join('')}</div>`);
  m.addEventListener('click', e => { const x = e.target.closest('[data-x]'); if (!x) return; closeModal(); cb(x.dataset.x); });
}
function setLabel(sets, idx) {
  const s = sets[idx]; if (s.type !== 'N') return s.type;
  let n = 0; for (let i = 0; i <= idx; i++) if (sets[i].type === 'N') n++; return n;
}
/* ---------- Entreno en curso: modo foco (un ejercicio cada vez) ---------- */
const SEL = {}; // serie seleccionada por ejercicio (en memoria)
const curSet = it => { const ei = active.items.indexOf(it); if (SEL[ei] != null && it.sets[SEL[ei]]) return SEL[ei]; const k = it.sets.findIndex(s => !s.done); return k < 0 ? it.sets.length - 1 : k; };
const kgStep = () => isLb() ? 5 : 2.5;
function exListHtml() {
  return `<div class="card"><label class="kick">Nombre del entreno</label><input value="${esc(active.name)}" data-f="wname" style="font-weight:700;margin-top:4px"></div>
    <div class="card tight">${active.items.map((it, i) => { const d = it.sets.filter(s => s.done).length, all = it.sets.length && d === it.sets.length; return `<button class="prow" data-a="fGo" data-v="${i}"><span class="pic ${all ? 'c-lime' : i === active.cur ? 'c-mint' : ''}">${all ? '<i class="ic ic-check"></i>' : `<b style="font-size:14px">${i + 1}</b>`}</span><span class="sp" style="min-width:0"><b style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(exName(it.exId))}</b><span class="m">${d}/${it.sets.length} series${it.ss ? ' · superserie' : ''}</span></span><span class="ch"><i class="ic ic-back"></i></span></button>`; }).join('') || '<div class="empty sm">Sin ejercicios</div>'}</div>
    <button class="btn btn-w" data-a="addEx" style="margin-bottom:10px"><i class="ic ic-plus"></i> Añadir ejercicio</button>
    <div class="row"><button class="btn btn-d sp" data-a="discard">Descartar entreno</button><button class="btn btn-ok sp" data-a="finish">Terminar</button></div>`;
}
function focusHtml(ei) {
  const it = active.items[ei], n = active.items.length, si = curSet(it), s = it.sets[si];
  const prev = lastSetsFor(it.exId, active.id, active.routineId), tl = targetLine(it.target), trir = it.target && it.target.rir !== '' && it.target.rir != null ? it.target.rir : '';
  const p = s ? prevMatch(prev, it.sets, si) : null;
  const phK = p ? num(p.kg) : (s && s.tkg !== '' && s.tkg != null ? num(s.tkg) : '');
  const phR = p ? num(p.reps) : (s && s.treps !== '' && s.treps != null ? num(s.treps) : (it.target && it.target.reps ? parseInt(it.target.reps) || '' : ''));
  const pl = prev.filter(x => x.type !== 'W'); const pTop = pl.length ? pl.reduce((b, x) => num(x.kg) * num(x.reps) > num(b.kg) * num(b.reps) ? x : b, pl[0]) : null;
  let h = `<div class="fprog">${active.items.map((x, i) => `<div><i style="width:${x.sets.length ? Math.round(x.sets.filter(y => y.done).length / x.sets.length * 100) : 0}%"></i></div>`).join('')}</div>`;
  h += `<div class="card${it.ss ? ' ss' : ''}">${hook('activeItem', it, ei)}<div class="exh">${thumb(exById(it.exId), true)}<div class="sp" style="min-width:0"><div class="kick">Ejercicio ${ei + 1} de ${n}</div><a class="t" href="#/ejercicio/${it.exId}">${esc(exName(it.exId))}</a>
      <div class="sm mut prev" data-a="fillPrev" data-ei="${ei}" data-si="${si}">${pTop ? `Anterior: ${fW(pTop.kg)} × ${num(pTop.reps)}${effTxt(pTop) ? ' · ' + esc(effTxt(pTop)) : ''}` : tl ? '' : 'Primera vez'}</div></div>
      <button class="ib" data-a="tec" data-ex="${it.exId}" title="Analizar técnica"><i class="ic ic-video"></i></button><button class="ib" data-a="exMenu" data-ei="${ei}"><i class="ic ic-dots"></i></button></div>
    ${tl ? `<div class="sm" style="margin:-4px 0 10px;color:var(--acc)"><i class="ic ic-target"></i> Objetivo: ${esc(tl)}</div>` : ''}
    ${it.cue ? `<div class="cue" style="margin:0 0 12px"><i class="ic ic-bulb"></i><span>${esc(it.cue).replace(/\n/g, '<br>')}</span></div>` : ''}
    <div class="setrow">${it.sets.map((x, k) => `<span class="${x.done ? 'd' : ''}${k === si ? ' c' : ''} ${esc(x.type)}" data-a="selSet" data-ei="${ei}" data-si="${k}">${x.type === 'N' ? 'Serie ' : ''}${setLabel(it.sets, k)}${x.done ? ' <i class="ic ic-check" style="width:12px;height:12px"></i>' : ''}</span>`).join('')}<span data-a="addSet" data-ei="${ei}" title="Añadir serie">+</span></div>`;
  if (s) {
    h += `<div class="step"><div class="st"><div class="kick">${U()}</div><input inputmode="decimal" value="${esc(inU(s.kg))}" data-f="kg" data-ei="${ei}" data-si="${si}" placeholder="${phK === '' ? '—' : esc(inU(phK).replace('.', ','))}"><div class="pm"><button data-a="stepKg" data-v="-1" data-ei="${ei}" data-si="${si}" aria-label="Menos peso">−</button><button data-a="stepKg" data-v="1" data-ei="${ei}" data-si="${si}" aria-label="Más peso">+</button></div></div>
      <div class="st"><div class="kick">Reps</div><input inputmode="numeric" value="${esc(s.reps)}" data-f="reps" data-ei="${ei}" data-si="${si}" placeholder="${phR === '' ? '—' : esc(phR)}"><div class="pm"><button data-a="stepReps" data-v="-1" data-ei="${ei}" data-si="${si}" aria-label="Menos repeticiones">−</button><button data-a="stepReps" data-v="1" data-ei="${ei}" data-si="${si}" aria-label="Más repeticiones">+</button></div></div></div>
      <div class="row" style="margin-bottom:12px"><span class="stype ${esc(s.type)}" data-a="stype" data-ei="${ei}" data-si="${si}" title="Tipo de serie">${s.type === 'N' ? setLabel(it.sets, si) : s.type}</span><span class="kick" style="margin-left:4px">RIR${trir !== '' ? ` <span class="mut">(obj. ${esc(trir)})</span>` : ''}</span><div class="seg lime sp" style="max-width:240px;margin-left:auto">${[0, 1, 2, 3, 4].map(v => `<span class="${String(s.rir) === String(v) ? 'on' : ''}" data-a="setRir" data-v="${v}" data-ei="${ei}" data-si="${si}">${v === 4 ? '4+' : v}</span>`).join('')}</div><input inputmode="decimal" value="${esc(s.rir != null ? s.rir : '')}" data-f="rir" data-ei="${ei}" data-si="${si}" style="display:none"></div>
      <button class="donebtn${s.done ? ' undo' : ''}" data-a="done" data-ei="${ei}" data-si="${si}"><span class="kn"><i class="ic ic-${s.done ? 'undo' : 'check'}"></i></span><span>${s.done ? 'Deshacer serie' : 'Serie hecha'}</span></button>`;
  } else h += `<div class="empty sm">Sin series. Pulsa + para añadir una.</div>`;
  h += `<div class="sm mut" id="evol${ei}" style="margin-top:10px">${exVolLine(it)}</div>
    <div class="row" style="margin-top:10px"><input placeholder="Nota…" value="${esc(it.note)}" data-f="note" data-ei="${ei}" style="padding:9px 12px;font-size:13px"><span class="sm mut" style="white-space:nowrap"><i class="ic ic-timer"></i> <input inputmode="decimal" data-f="rest" data-ei="${ei}" value="${fmtMin(it.rest)}" placeholder="min:seg" style="width:72px;padding:6px 8px;display:inline-block;text-align:center"></span>${it.sets.length ? `<button class="ib" data-a="delSet" data-ei="${ei}" title="Quitar última serie"><i class="ic ic-x"></i></button>` : ''}</div></div>`;
  h += `<div class="fnav">${ei > 0 ? `<button data-a="fPrev"><i class="ic ic-back"></i> Anterior</button>` : ''}${ei < n - 1 ? `<button class="btn-p" data-a="fNext">Siguiente <i class="ic ic-back" style="transform:rotate(180deg)"></i></button>` : `<button class="btn-p" data-a="finish">Terminar entreno</button>`}</div>`;
  return h;
}
function renderActive() {
  if (!active) { setHeader('Entreno'); view.innerHTML = '<div class="empty">No hay ningún entreno en curso.<br><br><button class="btn btn-p" data-a="fab">Entrenar</button></div>'; return; }
  const n = active.items.length; active.cur = Math.max(0, Math.min(active.cur || 0, n - 1));
  setHeader(active.name, false, `<button class="ib" data-a="exList" title="Lista de ejercicios"><i class="ic ic-clipboard"></i></button><button class="btn btn-ok btn-s" data-a="finish">Terminar</button>`);
  $('#kick').innerHTML = `<span id="wtimer">${clock((Date.now() - active.start) / 1000)}</span> · <span id="wsets">${active.items.reduce((a, i) => a + i.sets.filter(s => s.done).length, 0)}</span> series · <span id="wvol">${fW(wVolume({ items: active.items.map(i => ({ sets: i.sets.filter(s => s.done) })) }))}</span>`;
  const top = hook('activeTop');
  const main = top + (n ? focusHtml(active.cur) : `<div class="card" style="text-align:center;padding:30px 18px"><div class="kick">Entreno libre</div><h3 style="margin:8px 0">Añade tu primer ejercicio</h3><button class="btn btn-p" data-a="addEx" style="margin-top:8px"><i class="ic ic-plus"></i> Añadir ejercicio</button></div>`);
  view.innerHTML = MOBILE ? main : cols(main, exListHtml());
}
function setDone(ei, si, el) {
  const it = active.items[ei], s = it.sets[si];
  if (!s.done) {
    const kI = view.querySelector(`[data-f=kg][data-ei="${ei}"][data-si="${si}"]`), rI = view.querySelector(`[data-f=reps][data-ei="${ei}"][data-si="${si}"]`);
    if (s.kg === '' && kI && kI.placeholder && kI.placeholder !== '—') s.kg = String(fromU(kI.placeholder));
    if (s.reps === '' && rI && rI.placeholder && rI.placeholder !== '—') s.reps = num(rI.placeholder);
    if (s.reps === '' || s.reps === 0) return toast('Pon las repeticiones');
  }
  s.done = !s.done; saveActive();
  const nx = active.items[ei + 1], inSS = it.ss && nx && nx.ss === it.ss;
  if (s.done) {
    if (inSS) toast('Superserie: pasa a ' + exName(nx.exId)); else startRest(s.type !== 'W' ? it.rest : Math.min(it.rest, 60));
    const k = it.sets.findIndex(x => !x.done);
    if (k >= 0) SEL[ei] = k; else { delete SEL[ei]; if (nx) { active.cur = ei + 1; saveActive(); toast('¡Ejercicio completado!'); } }
  } else SEL[ei] = si;
  renderActive();
}
// deslizar a izquierda/derecha cambia de ejercicio
let tx = 0, ty = 0;
document.addEventListener('touchstart', e => { if (!(location.hash || '').startsWith('#/entreno')) return; tx = e.touches[0].clientX; ty = e.touches[0].clientY; }, { passive: true });
document.addEventListener('touchend', e => {
  if (!active || !(location.hash || '').startsWith('#/entreno') || $('#modal') || !tx) return; const dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty; tx = 0;
  if (Math.abs(dx) < 70 || Math.abs(dy) > 60 || e.target.closest('.setrow,input')) return;
  const n = active.items.length; if (dx < 0 && active.cur < n - 1) active.cur++; else if (dx > 0 && active.cur > 0) active.cur--; else return; saveActive(); renderActive();
}, { passive: true });
function refreshActiveStats() {
  if (!active) return;
  const v = $('#wvol'), s = $('#wsets');
  if (v) v.textContent = fW(wVolume({ items: active.items.map(i => ({ sets: i.sets.filter(s => s.done) })) }));
  active.items.forEach((it, ei) => { const e = document.getElementById('evol' + ei); if (e) e.innerHTML = exVolLine(it); });
  if (s) s.textContent = active.items.reduce((a, i) => a + i.sets.filter(s => s.done).length, 0);
}
async function finishWorkout() {
  const items = active.items.map(i => ({ exId: i.exId, note: i.note, ss: i.ss || undefined, pain: i.pain || undefined, sets: i.sets.filter(s => s.done).map(s => ({ type: s.type, kg: num(s.kg), reps: num(s.reps), rir: s.rir !== '' && s.rir != null ? num(s.rir) : '' })) })).filter(i => i.sets.length || i.pain);
  if (!items.length) { if (!await ask('No has marcado ninguna serie. ¿Descartar el entreno?')) return; active = null; saveActive(); stopRest(); return go('#/inicio'); }
  const w = { id: active.id, name: active.name || 'Entreno', start: active.start, end: Date.now(), routineId: active.routineId, items };
  w.volume = wVolume(w);
  w.prs = findPRs(w); w.records = w.prs.length;
  if (active.mood) w.mood = active.mood;
  EXT.onFinish.forEach(f => { try { f(w, active); } catch (e) { console.error(e); } });
  db.workouts.push(w);
  if (active.routineId && !(db.routines.find(r => r.id === active.routineId) || {}).remote && await ask('¿Actualizar la rutina con los pesos y repeticiones de hoy?')) {
    const r = db.routines.find(r => r.id === active.routineId);
    if (r) r.items = active.items.filter(i => !i.pend).map(i => ({ exId: i.exId, rest: i.rest, target: i.target || null, cue: i.cue || '', ss: i.ss || '', sets: i.sets.map(s => ({ type: s.type, kg: s.kg === '' ? '' : num(s.kg), reps: s.reps === '' ? '' : num(s.reps) })) }));
  }
  save(); // el entreno queda guardado antes de preguntar nada más
  for (const f of EXT.onFinishAsk) { try { await f(w, active); } catch (e) { console.error(e); } }
  save(); active = null; saveActive(); stopRest(); updWbar();
  toast(w.records ? `¡Entreno guardado! ${w.records} récord${w.records > 1 ? 's' : ''} nuevo${w.records > 1 ? 's' : ''}` : 'Entreno guardado'); go('#/workout/' + w.id);
}
/* Récords batidos frente a todo el historial anterior del ejercicio (la primera vez no cuenta) */
function findPRs(w) {
  const out = [];
  w.items.forEach(it => {
    const work = it.sets.filter(s => s.type !== 'W'); if (!work.length) return;
    const before = db.workouts.filter(x => x.id !== w.id && x.start < w.start).flatMap(x => x.items.filter(i => i.exId === it.exId));
    if (!before.length) return;
    const bs = before.flatMap(i => i.sets.filter(s => s.type !== 'W'));
    const best = (L, f) => Math.max(0, ...L.map(f));
    const cur = { kg: best(work, s => num(s.kg)), rm: best(work, s => e1rm(num(s.kg), num(s.reps))), vol: setsVol(it.sets) };
    const old = { kg: best(bs, s => num(s.kg)), rm: best(bs, s => e1rm(num(s.kg), num(s.reps))), vol: Math.max(0, ...before.map(i => setsVol(i.sets))) };
    if (cur.kg > old.kg) out.push({ exId: it.exId, k: 'kg', v: cur.kg, o: old.kg });
    if (cur.rm > old.rm + 0.01) out.push({ exId: it.exId, k: 'rm', v: cur.rm, o: old.rm });
    if (cur.vol > old.vol) out.push({ exId: it.exId, k: 'vol', v: cur.vol, o: old.vol });
  });
  return out;
}
const PRK = { kg: 'Mayor peso', rm: '1RM estimado', vol: 'Mejor volumen' };
const prevSession = w => sortedW().find(x => x.id !== w.id && x.start < w.start && (w.routineId ? x.routineId === w.routineId : x.name === w.name));

/* ---------- Calculadoras de discos y calentamiento ---------- */
const PLATES = { kg: [25, 20, 15, 10, 5, 2.5, 1.25], lb: [45, 35, 25, 10, 5, 2.5] };
const barW = () => num(db.settings.bar) || (isLb() ? 45 : 20); // en la unidad elegida
function platesFor(total) { // total y resultado en la unidad elegida
  let side = (total - barW()) / 2; const out = [];
  if (side < 0) return null;
  for (const p of PLATES[U()]) while (side >= p - 1e-6) { out.push(p); side -= p; }
  return { out, rest: Math.round(side * 2 * 100) / 100 };
}
const fmtP = n => (Math.round(n * 100) / 100).toLocaleString('es-ES');
const platesTxt = t => { const r = platesFor(t); if (!r) return 'menos que la barra'; return (r.out.length ? r.out.map(p => fmtP(p)).join(' + ') + ' por lado' : 'solo la barra') + (r.rest ? ` (faltan ${fmtP(r.rest)} ${U()})` : ''); };
function workKg(it) { // peso de trabajo: primera serie efectiva con peso, o la marca anterior, o el objetivo
  const s = it.sets.find(s => s.type !== 'W' && num(s.kg) > 0); if (s) return num(s.kg);
  const p = lastSetsFor(it.exId, active.id, active.routineId).find(s => s.type !== 'W' && num(s.kg) > 0); if (p) return num(p.kg);
  const t = it.sets.find(s => s.type !== 'W' && num(s.tkg) > 0); return t ? num(t.tkg) : 0;
}
function warmSets(w) { // w en la unidad elegida
  const inc = isLb() ? 5 : 2.5, b = barW(), out = [], rnd = x => Math.round(x / inc) * inc;
  if (w <= b) return out;
  out.push([b, 10]);
  [[.4, 5], [.6, 3], [.8, 2]].forEach(([f, r]) => { const x = rnd(w * f); if (x > out[out.length - 1][0] && x < w) out.push([x, r]); });
  return out;
}
function calcModal(kind, kg) {
  const m = modal(`<h2>${kind === 'plates' ? 'Calculadora de discos' : 'Calculadora de calentamiento'}</h2>
    <div class="grid2"><label class="sm mut">${kind === 'plates' ? 'Peso total' : 'Peso de trabajo'} (${U()})<input id="cw" inputmode="decimal" value="${kg ? inU(kg) : ''}"></label>
    <label class="sm mut">Barra (${U()})<input id="cb" inputmode="decimal" value="${fmtN(barW())}"></label></div>
    <div id="cr" style="margin-top:12px"></div><button class="btn btn-w" data-x="c" style="margin-top:12px">Cerrar</button>`);
  const draw = () => {
    const w = num($('#cw', m).value); db.settings.bar = num($('#cb', m).value) || ''; save();
    if (!w) { $('#cr', m).innerHTML = '<div class="sm mut">Escribe el peso.</div>'; return; }
    if (kind === 'plates') { $('#cr', m).innerHTML = `<div class="card"><div class="b">${fmtN(w)} ${U()}</div><div class="sm">${platesTxt(w)}</div></div>`; return; }
    const L = warmSets(w);
    $('#cr', m).innerHTML = (L.length ? `<table class="sets"><tr><th>Serie</th><th>Peso</th><th>Reps</th><th>Discos</th></tr>${L.map(([x, r], i) => `<tr><td><span class="stype W">W</span></td><td>${fmtN(x)} ${U()}</td><td>${r}</td><td class="xs mut">${platesTxt(x)}</td></tr>`).join('')}</table>` : '<div class="sm mut">El peso de trabajo es igual o menor que la barra.</div>')
      + '<div class="xs mut" style="margin-top:8px">Series de aproximación orientativas: no hace falta registrarlas.</div>';
  };
  m.addEventListener('input', draw); m.addEventListener('click', e => { if (e.target.closest('[data-x="c"]')) closeModal(); });
  draw();
}

/* Descanso */
let restEnd = 0;
function startRest(sec) { if (!sec) return; restEnd = Date.now() + sec * 1000; $('#rest').style.display = 'flex'; document.body.classList.add('hasrest'); tickRest(); }
function stopRest() { restEnd = 0; $('#rest').style.display = 'none'; document.body.classList.remove('hasrest'); }
function tickRest() {
  if (!restEnd) return;
  const left = (restEnd - Date.now()) / 1000;
  if (left <= 0) { stopRest(); try { navigator.vibrate && navigator.vibrate([300, 150, 300]); } catch (e) {} beep(); toast('¡Descanso terminado!'); return; }
  $('#restT').textContent = clock(Math.ceil(left));
}
function beep() { try { const c = new (window.AudioContext || window.webkitAudioContext)(), o = c.createOscillator(), g = c.createGain(); o.connect(g); g.connect(c.destination); o.frequency.value = 880; g.gain.value = .2; o.start(); o.stop(c.currentTime + .35); } catch (e) {} }
setInterval(() => { tickRest(); if (active) { const t = $('#wtimer'); if (t) t.textContent = clock((Date.now() - active.start) / 1000); const b = $('#wbarT'); if (b && b.offsetParent) b.textContent = clock((Date.now() - active.start) / 1000); const f = $('#fabT'); if (f) f.textContent = clock((Date.now() - active.start) / 1000); } }, 500);

/* ---------- Vistas ---------- */
const cols = (main, right) => MOBILE ? main : `<div class="wcols"><div class="wmain">${main}</div><div class="wright">${right}</div></div>`;
const activeBanner = () => ''; // sustituido por la barra flotante (#wbar)
function updWbar() {
  const b = $('#wbar'); if (!b) return;
  const show = !!(active && API.user && !(location.hash || '').startsWith('#/entreno'));
  b.style.display = show ? 'flex' : 'none'; document.body.classList.toggle('hasbar', show);
  if (show) { $('#wbarN').textContent = active.name || 'Entreno'; $('#wbarT').textContent = clock((Date.now() - active.start) / 1000); }
  const fab = $('#fab'); if (fab) { fab.classList.toggle('run', !!active); if (active) $('#fabT').textContent = clock((Date.now() - active.start) / 1000); }
  const sf = $('.sidefab .sft'); if (sf) sf.textContent = active ? 'Entreno en curso' : 'Entrenar';
}
/* Siguiente rutina del programa: la que sigue a la última hecha en su carpeta; si no hay historial, la primera */
function nextRoutine() {
  const RS = db.routines.filter(r => !r.forUser && r.items.length); if (!RS.length) return null;
  const last = sortedW().find(w => w.routineId && RS.some(r => r.id === w.routineId));
  if (!last) return { r: RS[0], L: RS.filter(r => (r.folder || 'Mis rutinas') === (RS[0].folder || 'Mis rutinas')), i: 0 };
  const lr = RS.find(r => r.id === last.routineId), L = RS.filter(r => (r.folder || 'Mis rutinas') === (lr.folder || 'Mis rutinas'));
  const i = (L.findIndex(r => r.id === lr.id) + 1) % L.length; return { r: L[i], L, i };
}
const estMin = r => window.App && App.Programa ? App.Programa.estMin(r) : Math.round(r.items.reduce((a, i) => a + i.sets.length * 2.2, 0) + r.items.length * 1.5);
const rMuscles = r => { const c = {}; r.items.forEach(i => { const e = exById(i.exId); if (!e) return; const g = App.Programa ? App.Programa.grp(e.muscle) : e.muscle; c[g] = (c[g] || 0) + i.sets.length; }); return Object.entries(c).sort((a, b) => b[1] - a[1]).map(x => x[0]); };
const RCOL = 6; const rColor = (r, L) => (L || db.routines.filter(x => !x.forUser)).findIndex(x => x.id === r.id) % RCOL;
/* Hoja "Entrenar" del botón central */
function fabSheet() {
  if (active) return (location.hash || '').startsWith('#/entreno') ? modal(`<div class="grab"></div><div class="passthru">${exListHtml()}</div>`) : go('#/entreno');
  const n = nextRoutine(), has = db.routines.some(r => !r.forUser && r.items.length);
  const m = modal(`<div class="grab"></div><h2 style="margin:0 0 14px">Entrenar</h2><div class="sheet">
    ${n ? `<button class="opt main" data-a="startR" data-id="${esc(n.r.id)}"><span class="oic"><i class="ic ic-back"></i></span><span class="sp"><b>${esc(n.r.name)}</b><span class="m">Lo que te toca · ${n.r.items.length} ejercicios · ~${estMin(n.r)} min</span></span></button>` : ''}
    ${has ? `<button class="opt" data-a="express"><span class="oic c-mint"><i class="ic ic-timer"></i></span><span class="sp"><b>Exprés</b><span class="m">Tu rutina recortada al tiempo que tengas</span></span></button>
    <button class="opt" data-a="otherPlace"><span class="oic c-amber"><i class="ic ic-swap"></i></span><span class="sp"><b>En otro sitio</b><span class="m">Hotel, casa con mancuernas, sin material</span></span></button>` : `<a class="opt" href="#/plan"><span class="oic c-lime"><i class="ic ic-target"></i></span><span class="sp"><b>Crear mi plan</b><span class="m">Cuestionario de 1 minuto</span></span></a>`}
    <a class="opt" href="#/tecnica"><span class="oic c-violet"><i class="ic ic-video"></i></span><span class="sp"><b>Analizar técnica</b><span class="m">Graba una serie y la IA la corrige</span></span></a>
    <button class="opt" data-a="emptyW"><span class="oic"><i class="ic ic-plus"></i></span><span class="sp"><b>Entreno libre</b><span class="m">Empieza vacío y añade sobre la marcha</span></span></button>${hook('fabSheet')}</div>`);
  const arrow = m.querySelector('.sheet .opt.main .oic .ic'); if (arrow) arrow.style.transform = 'rotate(180deg)'; // sin rutinas no hay opción principal
  m.addEventListener('click', e => { const x = e.target.closest('[data-a],a[href]'); if (!x) return; closeModal(); if (x.dataset.a === 'startR') { const r = db.routines.find(r => r.id === x.dataset.id); return startWorkout(r.name, r.items, r.id); } if (x.dataset.a === 'emptyW') return startWorkout('Entreno', []); if (x.dataset.a && EXT.actions[x.dataset.a]) EXT.actions[x.dataset.a](x.dataset, x); });
}
function workoutCard(w) {
  const P = App.Progreso;
  return `<div class="card" data-a="openW" data-id="${esc(w.id)}" style="cursor:pointer"><div class="row"><div class="sp"><h3 style="margin:0">${esc(w.name)}</h3><div class="xs mut">${fdt(w.start)} · ${dur(w.end - w.start)}</div></div>${w.records ? `<span class="tag c-gold"><i class="ic ic-trophy"></i> ${w.records}</span>` : ''}</div>
    <div class="mus" style="margin-top:10px"><span class="c-lime">${fW(w.volume != null ? w.volume : wVolume(w))}</span><span>${w.items.reduce((a, i) => a + i.sets.length, 0)} series</span>${P ? `<span>${P.pts(w)} pts</span>` : ''}</div>
    <div class="sm mut" style="margin-top:8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${w.items.map(i => esc(exName(i.exId))).join(' · ')}</div></div>`;
}
function feed(limit = 60) {
  const W = sortedW();
  if (!W.length) return `<div class="empty">Aún no hay entrenos.<br>Empieza uno desde <b>${MOBILE ? 'Entrenamiento' : 'Rutinas'}</b> o importa tu historial de Hevy en <b>${MOBILE ? 'Perfil → Ajustes' : 'Configuración'}</b>.<br><br><a class="btn btn-p" href="#/rutinas">Empezar</a></div>`;
  return W.slice(0, limit).map(workoutCard).join('') + (W.length > limit ? `<div class="empty sm">Mostrando los ${limit} últimos de ${W.length}</div>` : '');
}
function profileMini() {
  const W = db.workouts, last = sortedW()[0];
  return `<div class="card" style="text-align:center"><div class="av" style="width:64px;height:64px;font-size:30px;margin:0 auto 8px"><i class="ic ic-user"></i></div><div class="b">${esc(meName())}</div>
    <div class="stats" style="justify-content:center"><div><span>Entrenamientos</span><b>${W.length}</b></div><div><span>Análisis IA</span><b>${db.analyses.length}</b></div></div>
    <a class="btn btn-w" href="#/perfil">Ver perfil</a></div>
    ${last ? `<div class="card"><h3>Último entreno</h3><div class="sm b">${esc(last.name)}</div><div class="xs mut">${fdt(last.start)}</div></div>` : ''}
    <div class="card"><h3>Inicio rápido</h3><button class="btn btn-p btn-w" data-a="emptyW"><i class="ic ic-plus"></i> Empezar entreno vacío</button></div>`;
}
/* ---------- Hoy ---------- */
const ring = (r, frac, col, sw = 13) => { const c = 2 * Math.PI * r; return `<circle cx="60" cy="60" r="${r}" stroke="rgba(255,255,255,.1)" stroke-width="${sw}" fill="none"/><circle cx="60" cy="60" r="${r}" stroke="${col}" stroke-width="${sw}" fill="none" stroke-linecap="round" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${(c * (1 - Math.max(0, Math.min(1, frac)))).toFixed(1)}" transform="rotate(-90 60 60)"/>`; };
const todayKey = () => new Date().toISOString().slice(0, 10);
const todayMood = () => { const m = db.settings.mood; return m && m.d === todayKey() ? m : {}; };
const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
function heroCard() {
  const n = nextRoutine();
  if (!n) return `<a class="hero mut2" href="#/plan"><div class="kick">Empieza aquí</div><div class="big">Crea tu plan</div><div class="meta">Un cuestionario de 1 minuto y tendrás tus rutinas</div><div class="go"><i class="ic ic-back"></i></div></a>`;
  const r = n.r, ms = rMuscles(r).slice(0, 3);
  return `<div class="hero" data-a="startR" data-id="${esc(r.id)}"><div class="kick">Te toca${n.L.length > 1 ? ` · Día ${n.i + 1} de ${n.L.length}` : ''}</div><div class="big">${esc(r.name)}</div><div class="meta">${r.items.length} ejercicios · ~${estMin(r)} min</div>
    ${ms.length ? `<div class="chips">${ms.map(m => `<span>${esc(m)}</span>`).join('')}</div>` : ''}<div class="go"><i class="ic ic-back"></i></div></div>`;
}
function moodCard() {
  const md = todayMood(); if (md.sleep && md.energy) return '';
  return `<div class="card"><div class="row"><h3 class="sp" style="margin:0;font-size:16px">¿Cómo llegas hoy?</h3><span class="xs mut">1 mal · 5 genial</span></div>
    ${[['sleep', 'Sueño'], ['energy', 'Energía']].map(([k, l]) => `<div class="row" style="margin-top:10px"><span class="sm mut" style="width:62px">${l}</span><div class="seg sp">${[1, 2, 3, 4, 5].map(v => `<span class="${md[k] === v ? 'on' : ''}" data-a="mood" data-k="${k}" data-v="${v}">${v}</span>`).join('')}</div></div>`).join('')}</div>`;
}
function weekCard() {
  const P = App.Progreso, ws = weekStart(Date.now()), n = nextRoutine();
  const cur = P ? P.weekStats(ws) : { n: 0, vol: 0, pts: 0 }, last = P ? P.weekStats(ws - 7 * DAY) : { vol: 0 }, st = P ? P.streak() : { n: 0 };
  const goal = Math.max(n && n.L.length > 1 ? n.L.length : 3, 1);
  return `<a class="card ring" href="#/progreso"><svg width="96" height="96" viewBox="0 0 120 120">${ring(50, cur.n / goal, '#D7FF3A')}${ring(32, last.vol ? cur.vol / last.vol : (cur.vol ? 1 : 0), '#3AFFBE')}</svg>
    <div class="sp"><div class="kick">Tu semana</div><div class="kpi" style="font-size:22px">${cur.n} de ${goal} entrenos</div><div class="sm mut">${fW(cur.vol)} · ${cur.pts} pts${st.n ? ` · racha ${st.n} sem` : ''}</div>${last.vol ? `<div class="xs mut">Volumen frente a la semana pasada: ${diffTxt(cur.vol, last.vol)}</div>` : ''}</div></a>`;
}
function trainerCard() {
  const S = App.Seguimiento; if (!S) return '';
  const T = (API.trainers || []).map(t => t.id), e = S.EV.list.find(e => e.to_id === API.user.id && T.includes(e.from_id) && (e.kind === 'comment' || e.kind === 'note'));
  if (!e) return '';
  const name = (API.trainers.find(t => t.id === e.from_id) || {}).name || 'Tu entrenador';
  return `<a class="card row" href="#/avisos"><div class="avbig" style="width:38px;height:38px;font-size:16px;background:var(--warn)">${esc(name[0])}</div><div class="sp" style="min-width:0"><b class="sm">${esc(name)}</b><div class="sm mut" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc((e.body || {}).text || '')}</div></div><span class="mut">›</span></a>`;
}
function renderInicio() {
  const d = new Date(), u = (API.user || {}).name || '';
  setHeader(`Hola, ${u.split(' ')[0]}`, false, '', cap(d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'short' })));
  const W = sortedW();
  const main = hook('inicioTop') + heroCard() + moodCard() + weekCard() + hook('inicioMid') + trainerCard() +
    (W.length ? `<div class="row" style="margin:16px 0 8px"><h3 class="sp" style="margin:0">Últimos entrenos</h3><a class="sm" href="#/progreso?tab=hist">Ver todos</a></div>` + W.slice(0, MOBILE ? 2 : 4).map(workoutCard).join('') : '');
  view.innerHTML = cols(main, hook('inicioSide') + profileMini());
}
function renderWorkout(id) {
  const w = db.workouts.find(w => w.id === id);
  if (!w) return go('#/inicio');
  setHeader(w.name, true, `<button class="ib" data-a="delW" data-id="${esc(w.id)}"><i class="ic ic-trash"></i></button>`);
  const ps = prevSession(w), vol = wVolume(w), prs = w.prs || [];
  let h = `<div class="card"><div class="sm mut">${fdt(w.start)}</div><div class="stats"><div><span>Duración</span><b>${dur(w.end - w.start)}</b></div><div><span>Volumen</span><b>${fW(vol)}</b></div><div><span>Reps</span><b>${wReps(w)}</b></div>${prs.length ? `<div><span>Récords</span><b><i class="ic ic-trophy"></i> ${prs.length}</b></div>` : ''}</div>
    ${ps ? `<div class="sm" style="margin:4px 0 8px">Frente a la sesión anterior (${fdate(ps.start)}): ${diffTxt(vol, wVolume(ps))}</div>` : ''}
    <div class="row"><button class="btn btn-p sp" data-a="repeatW" data-id="${esc(w.id)}">Repetir entreno</button><button class="btn" data-a="shareW" data-id="${esc(w.id)}"><i class="ic ic-share"></i> Compartir</button></div></div>`;
  h += hook('workout', w);
  if (prs.length) h += `<div class="card"><h3><i class="ic ic-trophy" style="color:#ffc400"></i> Récords batidos</h3>${prs.map(p => `<div class="sm row" style="margin:5px 0"><span class="sp"><b>${esc(exName(p.exId))}</b> · ${PRK[p.k]}</span><b>${fW(p.v)}</b><span class="xs mut" style="margin-left:8px">antes ${fW(p.o)}</span></div>`).join('')}</div>`;
  w.items.forEach(it => {
    const pv = ps ? setsVol(ps.items.filter(i => i.exId === it.exId).flatMap(i => i.sets)) : 0, cv = setsVol(it.sets);
    h += `<div class="card"><div class="ex-h">${thumb(exById(it.exId))}<a href="#/ejercicio/${it.exId}">${esc(exName(it.exId))}</a></div>${it.note ? `<div class="sm mut">${esc(it.note)}</div>` : ''}
      <table class="sets"><tr><th>Serie</th><th>Peso y reps</th><th>RIR</th><th>1RM est.</th></tr>
      ${it.sets.map((s, i) => `<tr><td><span class="stype ${esc(s.type)}">${setLabel(it.sets, i)}</span></td><td>${fW(s.kg)} × ${num(s.reps)}</td><td>${esc(effTxt(s).replace('RIR ', ''))}</td><td class="mut">${s.type === 'W' ? '' : fmtN(toU(e1rm(num(s.kg), num(s.reps))))}</td></tr>`).join('')}</table>
      <div class="sm mut" style="margin-top:6px">Volumen: <b>${fW(cv)}</b>${pv ? ` · anterior ${fW(pv)} · ${diffTxt(cv, pv)}` : ''}</div></div>`;
  });
  view.innerHTML = h;
}
const closedF = new Set();
let planTab = 'rut';
const DL = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
function weekStrip() {
  const ws = weekStart(Date.now()), today = Math.floor((Date.now() - ws) / DAY), n = nextRoutine();
  const done = new Set(db.workouts.filter(w => w.start >= ws && w.start < ws + 7 * DAY).map(w => Math.floor((w.start - ws) / DAY)));
  return `<div class="week">${DL.map((d, i) => { const isT = i === today, ok = done.has(i);
    return `<div class="${ok ? 'd' : ''}${isT ? ' hoy' : ''}"${isT ? ' title="Hoy"' : ''}>${d}<b>${ok ? '<i class="ic ic-check"></i>' : isT && n ? esc(n.r.name.trim().slice(-1).toUpperCase()) : '·'}</b></div>`; }).join('')}</div>`;
}
function routineCard(r, L) {
  const ms = rMuscles(r).slice(0, 3), n = nextRoutine(), isNext = n && n.r.id === r.id;
  return `<div class="card rt"><div class="bar dot${rColor(r, L)}"></div><div class="body" data-a="editR" data-id="${esc(r.id)}"><div class="row"><h3 class="sp" style="margin:0">${esc(r.name)}</h3>${r.remote ? '<span class="tag">Entrenador</span>' : ''}</div>
    <div class="sm mut">${r.items.length ? `${r.items.length} ejercicios · ~${estMin(r)} min` : 'Sin ejercicios'}${isNext ? ' · <span style="color:var(--acc)">te toca</span>' : ''}</div>${ms.length ? `<div class="mus">${ms.map(m => `<span>${esc(m)}</span>`).join('')}</div>` : ''}</div>
    ${r.remote ? '' : `<button class="ib" data-a="rMenu" data-id="${esc(r.id)}"><i class="ic ic-dots"></i></button>`}<button class="play${isNext ? '' : ' dim'}" data-a="startR" data-id="${esc(r.id)}" aria-label="Empezar"><i class="ic ic-back"></i></button></div>`;
}
function routineCards() {
  const RS = db.routines.filter(r => !r.forUser);
  const names = [...new Set([...RS.filter(r => r.remote).map(r => r.folder), ...db.folders, ...RS.map(r => r.folder || 'Mis rutinas')])];
  if (!RS.length && !db.folders.length) return '<div class="empty">No tienes rutinas. Crea una con “Nueva rutina” o genera un plan.</div>';
  return names.map(f => {
    const L = RS.filter(r => (r.folder || 'Mis rutinas') === f), open = !closedF.has(f);
    return `<div class="row" style="margin:14px 0 8px;cursor:pointer" data-a="toggleF" data-v="${esc(f)}"><span class="mut">${open ? '▾' : '▸'}</span><b class="sp">${esc(f)} <span class="mut sm">(${L.length})</span></b>${L.some(r => r.remote) ? '' : `<button class="ib" data-a="fMenu" data-v="${esc(f)}" title="Opciones de la carpeta"><i class="ic ic-dots"></i></button>`}</div>` +
      (open ? hook('folder', f, L) + (L.length ? L.map(r => routineCard(r, RS)).join('') : '<div class="sm mut" style="padding:0 4px 8px">Carpeta vacía</div>') : '');
  }).join('');
}
const planTiles = () => `<div class="tiles"><a class="tile" href="#/plan"><span class="tic c-lime"><i class="ic ic-target"></i></span><span><b>Crear plan</b><span class="m">Cuestionario de 1 minuto</span></span></a>
  <button class="tile" data-a="newRoutine"><span class="tic"><i class="ic ic-clipboard"></i></span><span><b>Nueva rutina</b><span class="m">Desde cero</span></span></button>
  <button class="tile" data-a="newFolder"><span class="tic c-violet"><i class="ic ic-folder"></i></span><span><b>Nueva carpeta</b><span class="m">Agrupa una semana</span></span></button>
  <button class="tile" data-a="express"><span class="tic c-mint"><i class="ic ic-timer"></i></span><span><b>Exprés</b><span class="m">Recorta al tiempo que tengas</span></span></button>
  <button class="tile" data-a="otherPlace"><span class="tic c-amber"><i class="ic ic-swap"></i></span><span><b>En otro sitio</b><span class="m">Hotel, casa, sin material</span></span></button></div>`;
function planCal() {
  if (!calM) { const d = new Date(); calM = [d.getFullYear(), d.getMonth()]; }
  const [cy, cm] = calM, first = new Date(cy, cm, 1), days = new Date(cy, cm + 1, 0).getDate(), off = (first.getDay() + 6) % 7, now = new Date();
  const RS = db.routines.filter(r => !r.forUser), byDay = {}, used = new Map();
  db.workouts.forEach(w => { const d = new Date(w.start); if (d.getFullYear() !== cy || d.getMonth() !== cm) return; const r = RS.find(r => r.id === w.routineId); const k = r ? rColor(r, RS) : 'x'; byDay[d.getDate()] = k; if (r) used.set(r.id, r); else used.set('x', null); });
  let cal = DL.map(d => `<div class="hd">${d}</div>`).join('') + '<div></div>'.repeat(off);
  for (let d = 1; d <= days; d++) { const k = byDay[d], isT = now.getFullYear() === cy && now.getMonth() === cm && now.getDate() === d; cal += `<div class="${k == null ? '' : k === 'x' ? 'k0' : 'k' + k}${isT ? ' hoy' : ''}">${d}</div>`; }
  const n = nextRoutine(), nx = n && n.L.length > 1 ? n.L[(n.i + 1) % n.L.length] : null;
  return `<div class="card"><div class="row"><button class="ib" data-a="cal" data-v="-1"><i class="ic ic-back"></i></button><h3 class="sp" style="text-align:center;margin:0">${cap(first.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }))}</h3><button class="ib" data-a="cal" data-v="1"><i class="ic ic-back" style="transform:rotate(180deg)"></i></button></div><div class="cal" style="margin-top:8px">${cal}</div>
    <div class="sm mut" style="margin-top:8px">${Object.keys(byDay).length} días entrenados</div></div>
    ${used.size ? `<div class="leg">${[...used.entries()].map(([id, r]) => `<span><i class="dot${r ? rColor(r, RS) : 0}"></i>${r ? esc(r.name) : 'Entreno libre'}</span>`).join('')}</div>` : ''}
    ${n ? `<div class="card rt"><div class="bar dot${rColor(n.r, RS)}"></div><div class="body" data-a="editR" data-id="${esc(n.r.id)}"><div class="kick">Te toca</div><h3 style="margin:0">${esc(n.r.name)}</h3><div class="sm mut">${n.r.items.length} ejercicios · ~${estMin(n.r)} min</div></div><button class="play" data-a="startR" data-id="${esc(n.r.id)}" aria-label="Empezar"><i class="ic ic-back"></i></button></div>` : ''}
    ${nx ? `<div class="card rt" style="opacity:.75"><div class="bar dot${rColor(nx, RS)}"></div><div class="body" data-a="editR" data-id="${esc(nx.id)}"><div class="kick">Después</div><h3 style="margin:0">${esc(nx.name)}</h3><div class="sm mut">${nx.items.length} ejercicios · ~${estMin(nx)} min</div></div></div>` : ''}`;
}
const planTabs = () => `<div class="tabs">${[['rut', 'Rutinas'], ['cal', 'Calendario'], ['ex', 'Ejercicios']].map(([k, l]) => `<span class="${planTab === k ? 'on' : ''}" data-a="planTab" data-v="${k}">${l}</span>`).join('')}</div>`;
function renderRutinas(tab) {
  if (tab) planTab = tab;
  if (Date.now() - lastTR > 20000) loadTrainerRoutines().then(() => { if ((location.hash || '').startsWith('#/rutinas')) renderRutinas(); });
  const n = nextRoutine(), kick = n && n.L.length > 1 ? `Programa · ${n.L.length} días` : 'Mis rutinas';
  if (planTab === 'ex') return renderEjercicios();
  setHeader('Plan', false, '<button class="ib" data-a="newRoutine" title="Nueva rutina"><i class="ic ic-plus"></i></button>', kick);
  const body = planTab === 'cal' ? planCal() : weekStrip() + hook('rutinasTop') + routineCards() + '<div style="height:14px"></div>' + planTiles();
  view.innerHTML = MOBILE ? planTabs() + body : cols(planTabs() + body, planTiles());
}
function renderRemoteRutina(r) {
  setHeader(r.name, '#/rutinas');
  let h = `<div class="card"><div class="sm mut">Rutina de tu entrenador ${esc(r.trainer || '')}. Solo él puede modificarla.</div>${r.notes ? `<div class="cue" style="margin-top:8px"><i class="ic ic-bulb"></i><span>${esc(r.notes).replace(/\n/g, '<br>')}</span></div>` : ''}</div>`;
  r.items.forEach((it, ei) => {
    const tl = targetLine(it.target), nW = it.sets.filter(s => s.type === 'W').length, nN = it.sets.length - nW;
    h += `<div class="card${it.ss ? ' ss' : ''}">${hook('ssLabel', r.items, ei)}<div class="ex-h">${thumb(exById(it.exId))}<a href="#/ejercicio/${it.exId}">${esc(exName(it.exId))}</a></div>
      <div class="sm" style="margin-top:6px">${nW ? nW + ' de calentamiento · ' : ''}${nN} series${it.rest !== '' && it.rest != null ? ' · Descanso ' + restTxt(it.rest) : ''}</div>
      ${tl ? `<div class="sm" style="margin-top:4px;color:var(--acc)"><i class="ic ic-target"></i> Objetivo: ${esc(tl)}</div>` : ''}
      ${it.cue ? `<div class="cue"><i class="ic ic-bulb"></i><span>${esc(it.cue).replace(/\n/g, '<br>')}</span></div>` : ''}</div>`;
  });
  view.innerHTML = h + `<button class="btn btn-p btn-w" data-a="startR" data-id="${esc(r.id)}">Empezar rutina</button>`;
}
function renderRutina(id) {
  const r = db.routines.find(r => r.id === id);
  if (!r) return go('#/rutinas');
  if (r.remote) return renderRemoteRutina(r);
  setHeader(r.forUser ? 'Rutina para cliente' : 'Editar rutina', r.forUser ? '#/cliente/' + r.forUser : '#/rutinas', `<button class="ib" data-a="delR" data-id="${esc(r.id)}"><i class="ic ic-trash"></i></button>`);
  const fl = [...new Set([...db.folders, ...db.routines.map(r => r.folder).filter(Boolean)])];
  let h = `<div class="card"><label class="sm mut">Nombre</label><input value="${esc(r.name)}" data-r="name">
    ${r.forUser ? '' : `<label class="sm mut" style="display:block;margin-top:8px">Carpeta</label><input value="${esc(r.folder || '')}" data-r="folder" list="fold"><datalist id="fold">${fl.map(f => `<option value="${esc(f)}">`).join('')}</datalist>`}
    <label class="sm mut" style="display:block;margin-top:8px">Notas de la rutina${r.forUser ? ' para el usuario' : ''}</label><textarea data-r="notes" rows="2" placeholder="Objetivo del día, calentamiento general, avisos…" style="width:100%;padding:7px 10px;font-size:13px">${esc(r.notes || '')}</textarea></div>` + hook('editorTop', r);
  r.items.forEach((it, ei) => {
    h += `<div class="card${it.ss ? ' ss' : ''}">${hook('ssLabel', r.items, ei)}<div class="ex-h">${thumb(exById(it.exId))}<a href="#/ejercicio/${it.exId}">${esc(exName(it.exId))}</a>
      <button class="ib" data-a="rUp" data-ei="${ei}"><i class="ic ic-up"></i></button><button class="ib" data-a="rDown" data-ei="${ei}"><i class="ic ic-down"></i></button><button class="ib" data-a="rDel" data-ei="${ei}"><i class="ic ic-x"></i></button></div>
      <div class="grid2 sm" style="grid-template-columns:repeat(4,1fr);margin-top:6px">
        <label class="mut">Reps<input value="${esc((it.target || {}).reps || '')}" data-r="treps" data-ei="${ei}" placeholder="8-12" style="padding:6px"></label>
        <label class="mut">RIR<input value="${esc((it.target || {}).rir || '')}" data-r="trir" data-ei="${ei}" inputmode="decimal" style="padding:6px"></label>
        <label class="mut">RPE<input value="${esc((it.target || {}).rpe || '')}" data-r="trpe" data-ei="${ei}" inputmode="decimal" style="padding:6px"></label>
        <label class="mut">Descanso (s)<input value="${it.rest === '' || it.rest == null ? '' : it.rest}" data-r="rest" data-ei="${ei}" type="number" min="0" max="10000" inputmode="numeric" style="padding:6px"><span class="xs" id="rmin${ei}">${it.rest !== '' && it.rest != null ? '= ' + restTxt(it.rest) : ''}</span></label></div>
      <label class="sm mut" style="display:block;margin-top:6px">Indicaciones${r.forUser ? ' para el usuario' : ''}<textarea data-r="cue" data-ei="${ei}" rows="2" placeholder="Técnica, tempo, sensaciones…" style="width:100%;margin-top:4px;padding:7px 10px;font-size:13px">${esc(it.cue || '')}</textarea></label>
      <table class="sets"><tr><th>Serie</th><th>${U()}</th><th>Reps</th><th></th></tr>
      ${it.sets.map((s, si) => `<tr><td><span class="stype ${esc(s.type)}" data-a="rType" data-ei="${ei}" data-si="${si}">${setLabel(it.sets, si)}</span></td>
        <td><input inputmode="decimal" value="${esc(inU(s.kg))}" data-r="kg" data-ei="${ei}" data-si="${si}"></td><td><input inputmode="numeric" value="${esc(s.reps)}" data-r="reps" data-ei="${ei}" data-si="${si}" placeholder="${esc((it.target || {}).reps || '')}"></td>
        <td><button class="ib" data-a="rDelSet" data-ei="${ei}" data-si="${si}"><i class="ic ic-x"></i></button></td></tr>`).join('')}</table>
      <div class="row" style="margin-top:6px"><button class="btn-s sp" data-a="rAddSet" data-ei="${ei}">+ Añadir serie</button>${hook('editorItem', r, it, ei)}</div></div>`;
  });
  h += `<button class="btn btn-w" data-a="rAddEx" style="margin-bottom:10px">+ Añadir ejercicio</button>${hook('editorBottom', r)}${r.forUser ? '' : `<button class="btn btn-p btn-w" data-a="startR" data-id="${esc(r.id)}">Empezar rutina</button>`}`;
  view.innerHTML = h;
  view.dataset.rid = r.id;
}
let exFilter = { q: '', m: '', e: '' };
function renderEjercicios(selId) {
  const list = `${filterSelects('ex', exFilter.e, exFilter.m)}<input id="exq" placeholder="Buscar ejercicios" value="${esc(exFilter.q)}" style="margin:8px 0">
    <div class="sm mut" id="ext" style="margin:4px 0"></div><div class="card list" id="exl"></div>`;
  if (MOBILE) {
    planTab = 'ex'; setHeader('Plan', false, '<button class="btn-s" data-a="newEx">+ Personalizado</button>', 'Biblioteca');
    view.innerHTML = planTabs() + list;
  } else {
    setHeader('Ejercicios', false, '<button class="btn-s" data-a="newEx">+ Ejercicio personalizado</button>');
    view.innerHTML = `<div class="wex"><div class="wexl">${list}</div><div class="wexd" id="exd">${selId ? exDetail(selId) : '<div class="card empty">Haz clic en un ejercicio para ver sus estadísticas.</div>'}</div></div>`;
  }
  drawExList(selId);
  $('#exq').addEventListener('input', e => { exFilter.q = e.target.value; drawExList(selId); });
  $('#exE').addEventListener('change', e => { exFilter.e = e.target.value; drawExList(selId); });
  $('#exM').addEventListener('change', e => { exFilter.m = e.target.value; drawExList(selId); });
}
function drawExList(selId) {
  const ql = exFilter.q.toLowerCase();
  const cnt = {}; db.workouts.forEach(w => w.items.forEach(i => cnt[i.exId] = (cnt[i.exId] || 0) + 1));
  const L = db.exercises.filter(e => (!exFilter.m || e.muscle === exFilter.m) && (!exFilter.e || e.equip === exFilter.e) && (!ql || e.name.toLowerCase().includes(ql)))
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  $('#ext').textContent = (ql || exFilter.m || exFilter.e ? 'Resultados' : 'Todos los ejercicios') + ' (' + L.length + ')';
  $('#exl').innerHTML = L.map(e => `<div class="it ${e.id === selId ? 'sel' : ''}" data-a="openEx" data-id="${esc(e.id)}">${thumb(e)}<div class="sp"><div class="b">${esc(e.name)}</div><div class="sm mut">${esc(e.muscle)}${e.custom ? ' · <span class="tag">Personalizado</span>' : ''}</div></div><div class="xs mut">${cnt[e.id] ? cnt[e.id] + '×' : ''}</div></div>`).join('') || '<div class="empty">Nada encontrado</div>';
}
function exSessions(exId) {
  return sortedW().filter(w => w.items.some(i => i.exId === exId)).map(w => {
    const sets = w.items.filter(i => i.exId === exId).flatMap(i => i.sets);
    const work = sets.filter(s => s.type !== 'W');
    return { w, sets, maxKg: Math.max(0, ...work.map(s => num(s.kg))), best1rm: Math.max(0, ...work.map(s => e1rm(num(s.kg), num(s.reps)))),
      bestVol: Math.max(0, ...work.map(s => num(s.kg) * num(s.reps))), maxReps: Math.max(0, ...work.map(s => num(s.reps))), vol: work.reduce((a, s) => a + num(s.kg) * num(s.reps), 0) };
  });
}
let exTab = 'stats', exRange = 12;
function renderEjercicio(id) {
  const e = exById(id); if (!e) return go('#/ejercicios');
  if (!MOBILE) return renderEjercicios(id);
  setHeader(e.name, true, e.custom ? `<button class="ib" data-a="delEx" data-id="${esc(e.id)}"><i class="ic ic-trash"></i></button>` : '');
  view.innerHTML = exDetail(id);
}
function exDetail(id) {
  const e = exById(id); if (!e) return '';
  const S = exSessions(id);
  let h = `<div class="card">${window.exImgUrl(e.name) ? `<div class="exph"><img loading="lazy" src="${window.exImgUrl(e.name,0)}" data-fb="p"><img loading="lazy" src="${window.exImgUrl(e.name,1)}" data-fb="r"></div>` : ''}${MOBILE ? '' : `<div class="row"><h2 class="sp" style="margin:0 0 6px">${esc(e.name)}</h2>${e.custom ? `<button class="ib" data-a="delEx" data-id="${esc(e.id)}"><i class="ic ic-trash"></i></button>` : ''}</div>`}
    <div class="sm"><span class="mut">Equipamiento:</span> ${esc(e.equip)}</div><div class="sm"><span class="mut">Grupo muscular principal:</span> ${esc(e.muscle)}</div>${e.secondary ? `<div class="sm"><span class="mut">Grupo muscular secundario:</span> ${esc(e.secondary)}</div>` : ''}
    <button class="btn btn-p btn-w" style="margin-top:10px" data-a="tec" data-ex="${esc(e.id)}"><i class="ic ic-video"></i> Analizar técnica con IA</button></div>
    <div style="margin-bottom:10px">${[['stats', 'Estadísticas'], ['hist', 'Historial'], ['how', 'Indicaciones'], ['rec', 'Récords']].map(([k, l]) => `<span class="chip ${exTab === k ? 'on' : ''}" data-a="exTab" data-v="${k}">${l}</span>`).join('')}</div>`;
  if (exTab === 'stats') {
    const from = exRange ? Date.now() - exRange * 7 * DAY : 0;
    const P = S.filter(s => s.w.start >= from).reverse();
    h += `<div style="margin-bottom:8px">${[[12, 'Últimas 12 semanas'], [52, 'Último año'], [0, 'Todo']].map(([v, l]) => `<span class="chip ${exRange === v ? 'on' : ''}" data-a="exRange" data-v="${v}">${l}</span>`).join('')}</div>`;
    [['maxKg', 'Mayor peso'], ['best1rm', 'Repetición máxima (1RM est.)'], ['bestVol', 'Mejor volumen de la serie'], ['vol', 'Volumen de la sesión']].forEach(([k, l]) => {
      const pts = P.filter(s => s[k] > 0).map(s => ({ x: s.w.start, y: toU(s[k]) }));
      const best = pts.length ? Math.max(...pts.map(p => p.y)) : 0;
      h += `<div class="card"><div class="row"><h3 class="sp">${l}</h3><b>${best ? fmtN(best) + ' ' + U() : ''}</b></div>${lineChart(pts)}</div>`;
    });
    const an = db.analyses.filter(a => a.exId === id).sort((a, b) => a.date - b.date);
    if (an.length) h += `<div class="card"><h3>Nota de técnica (IA)</h3>${lineChart(an.map(a => ({ x: a.date, y: a.score })), { min: 0, max: 10, color: '#3AFFBE' })}</div>`;
  } else if (exTab === 'hist') {
    h += S.length ? S.map(s => `<div class="card" data-a="openW" data-id="${esc(s.w.id)}" style="cursor:pointer"><div class="row"><b class="sp">${esc(s.w.name)}</b><span class="sm mut">${fdate(s.w.start)}</span></div>
      ${s.sets.map((x, i) => `<div class="sm"><span class="stype ${esc(x.type)}" style="width:26px;height:22px;font-size:12px">${setLabel(s.sets, i)}</span> ${fW(x.kg)} × ${num(x.reps)}${effTxt(x) ? ' · ' + esc(effTxt(x)) : ''}</div>`).join('')}</div>`).join('') : '<div class="empty">Sin historial</div>';
  } else if (exTab === 'rec') {
    const best = (k) => S.reduce((b, s) => s[k] > (b ? b[k] : 0) ? s : b, null);
    const rows = [['maxKg', 'Mayor peso', 'kg'], ['best1rm', '1RM estimado', 'kg'], ['bestVol', 'Mejor volumen por serie', 'kg'], ['vol', 'Mejor volumen de sesión', 'kg'], ['maxReps', 'Más repeticiones', 'reps']];
    h += `<div class="card list">${rows.map(([k, l, u]) => { const b = best(k); return `<div class="it"><div class="sp">${l}</div><div style="text-align:right"><b>${b ? (u === 'kg' ? fW(b[k]) : fmtN(b[k]) + ' ' + u) : '—'}</b>${b ? `<div class="xs mut">${fdate(b.w.start)}</div>` : ''}</div></div>`; }).join('')}</div>`;
    const rm = {}; S.forEach(s => s.sets.filter(x => x.type !== 'W').forEach(x => { const r = num(x.reps); if (r >= 1 && r <= 12 && num(x.kg) > (rm[r] || 0)) rm[r] = num(x.kg); }));
    const ks = Object.keys(rm).sort((a, b) => a - b);
    if (ks.length) h += `<div class="card"><h3>Mejor peso por repeticiones</h3><table class="sets"><tr><th>Reps</th><th>Peso</th></tr>${ks.map(k => `<tr><td>${k}</td><td>${fW(rm[k])}</td></tr>`).join('')}</table></div>`;
  } else {
    h += `<div class="card"><textarea data-a="howto" data-id="${esc(e.id)}" style="min-height:120px" placeholder="Escribe aquí tus indicaciones de técnica">${esc(e.howto || '')}</textarea><div class="xs mut" style="margin-top:6px">Se guardan solas.</div></div>`;
  }
  return h;
}
/* ---------- Progreso ---------- */
let progTab = 'body';
const GRP = e => App.Programa ? App.Programa.grp(e.muscle) : e.muscle;
function groupSets(fromDays) {
  const c = {}, from = Date.now() - fromDays * DAY;
  db.workouts.filter(w => w.start >= from).forEach(w => w.items.forEach(i => { const e = exById(i.exId); if (!e) return; const n = i.sets.filter(s => s.type !== 'W').length; const g = GRP(e); c[g] = (c[g] || 0) + n; }));
  return c;
}
function bodyMap() {
  const c = groupSets(7);
  const zone = { Pecho: c['Pecho'] || 0, Espalda: (c['Espalda'] || 0) + (c['Espalda baja'] || 0), Hombros: c['Hombros'] || 0,
    Brazos: (c['Bíceps'] || 0) + (c['Tríceps'] || 0) + (c['Antebrazos'] || 0), Core: c['Abdominales'] || 0,
    Pierna: (c['Cuádriceps'] || 0) + (c['Isquiotibiales'] || 0) + (c['Glúteos'] || 0) + (c['Pantorrillas'] || 0) + (c['Abductores'] || 0) + (c['Aductores'] || 0) };
  const mx = Math.max(1, ...Object.values(zone));
  const col = v => v ? `rgba(215,255,58,${(0.18 + 0.72 * v / mx).toFixed(2)})` : 'rgba(255,255,255,.1)';
  const lg = App.Progreso ? App.Progreso.lagging() : [];
  return `<div class="card map"><svg width="120" height="216" viewBox="0 0 130 234" aria-hidden="true"><g>
      <circle cx="65" cy="20" r="15" fill="rgba(255,255,255,.1)"/>
      <circle cx="37" cy="46" r="10" fill="${col(zone.Hombros)}"/><circle cx="93" cy="46" r="10" fill="${col(zone.Hombros)}"/>
      <rect x="44" y="40" width="42" height="56" rx="12" fill="${col(zone.Pecho)}"/>
      <rect x="17" y="58" width="16" height="56" rx="8" fill="${col(zone.Brazos)}"/><rect x="97" y="58" width="16" height="56" rx="8" fill="${col(zone.Brazos)}"/>
      <rect x="46" y="100" width="38" height="32" rx="10" fill="${col(zone.Core)}"/>
      <rect x="42" y="136" width="21" height="84" rx="10" fill="${col(zone.Pierna)}"/><rect x="67" y="136" width="21" height="84" rx="10" fill="${col(zone.Pierna)}"/></g></svg>
    <div class="mleg sp"><div class="kick" style="margin-bottom:8px">Series · 7 días</div>
      ${Object.entries(zone).map(([g, v]) => `<div><i style="background:${col(v)}"></i>${g} · <b>${v}</b></div>`).join('')}
      ${lg.length ? `<div style="color:var(--warn);font-weight:700;margin-top:6px"><i class="ic ic-warn"></i> Rezagados: ${lg.map(x => esc(x.m)).join(', ')}</div>` : ''}</div></div>`;
}
function recentPRs() {
  const L = [];
  sortedW().forEach(w => { (w.prs || []).forEach(p => { if (L.length < 6 && !L.some(x => x.exId === p.exId && x.k === p.k)) L.push(Object.assign({ w }, p)); }); });
  if (!L.length) return '';
  return `<div class="card"><div class="kick" style="margin-bottom:4px">Récords recientes</div>${L.map(p => `<div class="rec" data-a="openEx" data-id="${esc(p.exId)}" style="cursor:pointer"><div><b class="sm">${esc(exName(p.exId))}</b><div class="xs mut">${PRK[p.k]} · ${fdate(p.w.start)}</div></div><div style="text-align:right"><b>${p.k === 'rm' ? fmtN(toU(p.v)) + ' ' + U() : fW(p.v)}</b><div class="up">+${fmtN(toU(p.v - p.o))}</div></div></div>`).join('')}</div>`;
}
function renderProgreso(params) {
  if (params && params.tab) progTab = params.tab;
  setHeader('Progreso', false, '', 'Últimas 12 semanas');
  const P = App.Progreso, st = P ? P.streak() : { n: 0 }, ach = P ? P.achievements() : [];
  const an = db.analyses, avg = an.length ? an.reduce((a, x) => a + x.score, 0) / an.length : null;
  const tabs = `<div class="tabs">${[['body', 'Cuerpo'], ['res', 'Resumen'], ['hist', 'Historial']].map(([k, l]) => `<span class="${progTab === k ? 'on' : ''}" data-a="progTab" data-v="${k}">${l}</span>`).join('')}</div>`;
  let h = '';
  if (progTab === 'hist') h = feed(40);
  else if (progTab === 'body') h = bodyMap() + `<div class="tiles">
      <a class="tile" href="#/logros"><span class="tic c-gold"><i class="ic ic-trophy"></i></span><span><b>Logros</b><span class="m">${ach.filter(x => x.ok).length} de ${ach.length}${st.n ? ` · racha ${st.n} sem` : ''}</span></span></a>
      <a class="tile" href="#/tecnica"><span class="tic c-violet"><i class="ic ic-video"></i></span><span><b>Técnica</b><span class="m">${avg != null ? 'Nota media ' + fmtN(avg) : 'Analiza una serie'}</span></span></a>
      <a class="tile" href="#/estadisticas"><span class="tic c-lime"><i class="ic ic-chart"></i></span><span><b>Estadísticas</b><span class="m">Estancamiento y más</span></span></a>
      <a class="tile" href="#/amigos"><span class="tic c-mint"><i class="ic ic-users"></i></span><span><b>Ranking</b><span class="m">Amigos y comunidad</span></span></a>${hook('progTiles')}</div>`;
  else h = statsCard() + recentPRs() + hook('meas') + measCard() + `<div class="tiles"><a class="tile" href="#/medidas"><span class="tic c-mint"><i class="ic ic-ruler"></i></span><span><b>Medidas</b><span class="m">Historial completo</span></span></a><a class="tile" href="#/fotos"><span class="tic c-violet"><i class="ic ic-body"></i></span><span><b>Fotos</b><span class="m">Comparar progreso</span></span></a></div>`;
  view.innerHTML = MOBILE ? tabs + h : cols(tabs + h, recsCard() + calCard());
}
/* --- Perfil y sus secciones --- */
let pMetric = 'dur', calM = null;
function statsCard() {
  const W = db.workouts, ws = weekStart(Date.now()), bars = [];
  for (let k = 11; k >= 0; k--) {
    const a = ws - k * 7 * DAY, b = a + 7 * DAY, L = W.filter(w => w.start >= a && w.start < b);
    const v = pMetric === 'dur' ? L.reduce((s, w) => s + (w.end - w.start) / 36e5, 0) : pMetric === 'reps' ? L.reduce((s, w) => s + wReps(w), 0) : toU(L.reduce((s, w) => s + wVolume(w), 0));
    bars.push({ v, l: new Date(a).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }) });
  }
  const unit = { dur: 'h', reps: 'reps', vol: U() }[pMetric];
  return `<div class="card"><div class="sm"><b>${fmtN(bars[11].v)} ${unit}</b> <span class="mut">esta semana · últimas 12 semanas</span></div>${barChart(bars)}
    <div>${[['dur', 'Duración'], ['vol', 'Volumen'], ['reps', 'Repeticiones']].map(([k, l]) => `<span class="chip ${pMetric === k ? 'on' : ''}" data-a="pMetric" data-v="${k}">${l}</span>`).join('')}</div></div>`;
}
function calCard() {
  const W = db.workouts;
  if (!calM) { const d = new Date(); calM = [d.getFullYear(), d.getMonth()]; }
  const [cy, cm] = calM, first = new Date(cy, cm, 1), days = new Date(cy, cm + 1, 0).getDate(), off = (first.getDay() + 6) % 7;
  const trained = new Set(W.filter(w => { const d = new Date(w.start); return d.getFullYear() === cy && d.getMonth() === cm; }).map(w => new Date(w.start).getDate()));
  let cal = ['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(d => `<div class="hd">${d}</div>`).join('') + '<div></div>'.repeat(off);
  for (let d = 1; d <= days; d++) cal += `<div class="${trained.has(d) ? 'on' : ''}">${d}</div>`;
  return `<div class="card"><div class="row"><button class="ib" data-a="cal" data-v="-1"><i class="ic ic-back"></i></button><h3 class="sp" style="text-align:center;margin:0">${first.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })}</h3><button class="ib" data-a="cal" data-v="1">›</button></div><div class="cal" style="margin-top:8px">${cal}</div><div class="sm mut" style="margin-top:6px">${trained.size} días entrenados</div></div>`;
}
function recsCard() {
  const recs = db.exercises.map(e => { const S = exSessions(e.id); return { e, n: S.length, best: Math.max(0, ...S.map(s => s.best1rm)), kg: Math.max(0, ...S.map(s => s.maxKg)) }; }).filter(r => r.n).sort((a, b) => b.n - a.n).slice(0, 10);
  return `<div class="card"><h3>Récords personales</h3><div class="list">${recs.length ? recs.map(r => `<div class="it" data-a="openEx" data-id="${esc(r.e.id)}"><div class="sp"><div class="b sm">${esc(r.e.name)}</div><div class="xs mut">${r.n} sesiones</div></div><div style="text-align:right" class="sm"><b>${fW(r.kg)}</b><div class="xs mut">1RM ${fW(r.best)}</div></div></div>`).join('') : '<div class="empty sm">Sin récords aún</div>'}</div></div>`;
}
function muscleCard() {
  const c = {}, from = Date.now() - 30 * DAY;
  db.workouts.filter(w => w.start >= from).forEach(w => w.items.forEach(i => { const e = exById(i.exId); if (!e) return; const n = i.sets.filter(s => s.type !== 'W').length; c[e.muscle] = (c[e.muscle] || 0) + n; }));
  const L = Object.entries(c).sort((a, b) => b[1] - a[1]);
  return `<div class="card"><h3>Distribución muscular <span class="sm mut">(últimos 30 días, series)</span></h3>${L.length ? L.map(([m, n]) => `<div class="sm row" style="margin:5px 0"><span style="width:120px">${esc(m)}</span><div class="sp prog" style="margin:0"><div style="width:${Math.round(n / L[0][1] * 100)}%"></div></div><b style="width:34px;text-align:right">${n}</b></div>`).join('') : '<div class="empty sm">Sin datos aún</div>'}</div>`;
}
function measCard() {
  let h = `<div class="card"><div class="row"><h3 class="sp">Medidas corporales</h3><button class="btn-s" data-a="addMeas">+ Añadir</button></div>`;
  MEAS.forEach(t => {
    const L = db.measures.filter(m => m.type === t).sort((a, b) => a.date - b.date);
    if (!L.length) return;
    const last = L[L.length - 1], prev = L[L.length - 2];
    h += `<div style="margin-top:10px"><div class="row"><b class="sp sm">${t}</b><b>${fmtN(mV(t, last.value))} ${MEAS_U[t]}</b>${prev ? `<span class="xs mut">${last.value - prev.value >= 0 ? '+' : ''}${fmtN(mV(t, last.value) - mV(t, prev.value))}</span>` : ''}<button class="ib" style="font-size:13px" data-a="delMeas" data-id="${esc(last.id)}" title="Borrar último"><i class="ic ic-x"></i></button></div>${L.length > 1 ? lineChart(L.map(m => ({ x: m.date, y: mV(t, m.value) }))) : ''}</div>`;
  });
  if (!db.measures.length) h += '<div class="empty sm">Registra tu peso y medidas para ver la evolución</div>';
  return h + '</div>' + hook('meas');
}
function profileHead() {
  const W = db.workouts, u = API.user || {};
  return `<div class="card"><div class="row"><div class="avbig">${esc((meName()[0] || '?').toUpperCase())}</div><div class="sp"><h2 style="margin:0">${esc(meName())}</h2><div class="sm mut">${esc(u.email || '')}${u.role === 'trainer' ? ' · Entrenador' : ''}</div></div></div>
    <div class="stats"><div><span>Entrenos</span><b>${W.length}</b></div><div><span>Volumen total</span><b>${fmtN(toU(W.reduce((s, w) => s + wVolume(w), 0)) / 1000)} ${isLb() ? 'mil lb' : 't'}</b></div><div><span>Análisis IA</span><b>${db.analyses.length}</b></div></div></div>`;
}
const prow = (href, cls, ic, t, m) => `<a class="prow" href="${href}"><span class="pic ${cls}"><i class="ic ic-${ic}"></i></span><span class="sp" style="min-width:0"><b>${t}</b><span class="m">${m}</span></span><span class="ch"><i class="ic ic-back"></i></span></a>`;
function renderPerfil() {
  const W = db.workouts, T = API.trainers || [];
  setHeader('Perfil', false, '<a class="ib" href="#/ajustes" style="text-decoration:none" aria-label="Configuración"><i class="ic ic-gear"></i></a>', W.length ? 'Desde ' + fdate(Math.min(...W.map(w => w.start))) : '');
  const main = profileHead() + hook('perfilTop') + `<div class="card tight">
      ${isTrainer() ? prow('#/entrenadores', 'c-lime', 'users', 'Mis usuarios', 'Seguimiento, rutinas e invitaciones') : ''}
      ${T.length ? prow('#/avisos', 'c-amber', 'user', T.length > 1 ? 'Mis entrenadores' : 'Mi entrenador', esc(T.map(t => t.name).join(', '))) : ''}
      ${prow('#/amigos', 'c-mint', 'users', 'Comunidad', 'Amigos, actividad y ranking semanal')}
      ${prow('#/avisos', 'c-lime', 'bell', 'Avisos', 'Comentarios, mensajes y cuestionarios')}</div>
    <div class="card tight">
      ${prow('#/tecnica', 'c-violet', 'video', 'Técnica IA', 'Tus análisis guardados')}
      ${prow('#/ajustes', '', 'gear', 'Ajustes', 'Unidad, descanso, privacidad y datos')}
      <button class="prow" data-a="logout"><span class="pic c-red"><i class="ic ic-logout"></i></span><span class="sp"><b>Cerrar sesión</b></span></button></div>`;
  view.innerHTML = MOBILE ? main : cols(main, accountCard() + recsCard());
}
function renderSub(kind) {
  const titles = { estadisticas: 'Estadísticas', medidas: 'Medidas', calendario: 'Calendario', ajustes: 'Configuración' };
  setHeader(titles[kind], MOBILE ? '#/perfil' : false);
  if (kind === 'estadisticas') view.innerHTML = statsCard() + hook('stats') + muscleCard() + recsCard();
  else if (kind === 'medidas') view.innerHTML = measCard();
  else if (kind === 'calendario') view.innerHTML = planCal();
  else view.innerHTML = accountCard() + settingsCard();
}
function settingsCard() {
  return `<div class="card"><h3>Entreno</h3>
    <div class="row sm"><span class="sp">Descanso por defecto</span><input inputmode="decimal" data-a="setRest" value="${fmtMin(db.settings.rest)}" placeholder="min:seg" style="width:90px;padding:6px 8px"> <span style="margin-left:4px">min</span></div>
    <div class="row sm" style="margin-top:8px"><span class="sp">Unidad de peso</span><select data-a="setUnit" style="width:120px"><option value="kg" ${isLb() ? '' : 'selected'}>Kilos (kg)</option><option value="lb" ${isLb() ? 'selected' : ''}>Libras (lb)</option></select></div>
    <div class="row sm" style="margin-top:8px"><span class="sp">Peso de la barra</span><input inputmode="decimal" data-a="setBar" value="${fmtN(barW())}" style="width:90px;padding:6px 8px"> <span style="margin-left:4px">${U()}</span></div></div>
    <div class="card"><h3>Datos</h3><div class="grid2"><button class="btn-s" data-a="export"><i class="ic ic-download"></i> Exportar copia</button><button class="btn-s" data-a="import"><i class="ic ic-upload"></i> Importar copia</button>
    <button class="btn-s" data-a="hevy" style="grid-column:span 2"><i class="ic ic-import"></i> Importar CSV de Hevy</button>
    <button class="btn-s" data-a="restoreR" style="grid-column:span 2"><i class="ic ic-undo"></i> Restaurar rutinas originales</button>
    <button class="btn-s btn-d" data-a="wipe" style="grid-column:span 2">Borrar todos los datos</button></div>
    <div class="xs mut" style="margin-top:8px">Los datos se guardan solo en este dispositivo/navegador. Exporta una copia de vez en cuando. CSV de Hevy: app Hevy → Perfil → Ajustes → Exportar e importar datos → Exportar entrenamientos.</div></div>
    ${hook('settings')}<div class="card sm mut">Biblioteca: ${db.exercises.length} ejercicios · Versión ${MOBILE ? 'móvil' : 'web'}</div>`;
}
function addMeasure() {
  const m = modal(`<h2>Nueva medida</h2><select id="mt">${MEAS.map(x => `<option>${x}</option>`).join('')}</select>
    <div class="grid2" style="margin-top:8px"><input id="mv" inputmode="decimal" placeholder="Valor"><input id="md" type="date" value="${new Date().toISOString().slice(0, 10)}"></div>
    <div class="row" style="margin-top:10px"><button class="btn sp" data-x="c">Cancelar</button><button class="btn btn-p sp" data-x="s">Guardar</button></div>`);
  m.addEventListener('click', e => {
    const x = e.target.closest('[data-x]'); if (!x) return;
    if (x.dataset.x === 's') { const t = $('#mt', m).value, v = t === 'Peso corporal' ? fromU($('#mv', m).value) : num($('#mv', m).value); if (!v) return toast('Pon un valor'); db.measures.push({ id: uid(), type: t, value: v, date: new Date($('#md', m).value + 'T12:00').getTime() || Date.now() }); save(); }
    closeModal(); route();
  });
}

/* ---------- Importar CSV de Hevy ---------- */
function parseCSV(text) {
  const rows = []; let row = [], f = '', q = false;
  text = text.replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); f = ''; if (row.length > 1 || row[0] !== '') rows.push(row); row = []; }
    else f += c;
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  return rows;
}
const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11, ene: 0, abr: 3, ago: 7, dic: 11 };
function parseHevyDate(s) {
  if (!s) return NaN;
  const m = s.trim().match(/^(\d{1,2})\s+([A-Za-zé]+)\.?\s+(\d{4}),?\s+(\d{1,2}):(\d{2})/);
  if (m) { const mo = MONTHS[m[2].toLowerCase().slice(0, m[2].toLowerCase().startsWith('sept') ? 4 : 3)]; if (mo != null) return new Date(+m[3], mo, +m[1], +m[4], +m[5]).getTime(); }
  const iso = s.trim().match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
  if (iso) return new Date(+iso[1], iso[2] - 1, +iso[3], +iso[4], +iso[5]).getTime();
  return Date.parse(s);
}
function importHevy(text) {
  const rows = parseCSV(text); if (rows.length < 2) return { added: 0, skipped: 0, newEx: 0 };
  const H = rows[0].map(h => h.trim().toLowerCase()); const col = n => H.indexOf(n);
  const ci = { title: col('title'), st: col('start_time'), en: col('end_time'), ex: col('exercise_title'), note: col('exercise_notes'), type: col('set_type'), kg: col('weight_kg'), reps: col('reps'), rpe: col('rpe'), desc: col('description') };
  if (ci.st < 0 || ci.ex < 0) throw new Error('El CSV no tiene el formato de Hevy');
  const T = { normal: 'N', warmup: 'W', failure: 'F', dropset: 'D' };
  const groups = new Map(); let newEx = 0;
  const existing = new Set(db.workouts.map(w => Math.round(w.start / 6e4)));
  const findEx = name => {
    let e = db.exercises.find(x => x.name.toLowerCase() === name.toLowerCase());
    if (!e) { e = { id: uid(), name, muscle: 'Otro', secondary: '', equip: 'Otro', profile: 'generic', howto: '', custom: true }; db.exercises.push(e); newEx++; }
    return e.id;
  };
  rows.slice(1).forEach(r => {
    const start = parseHevyDate(r[ci.st]); if (isNaN(start)) return;
    const key = (r[ci.title] || '') + '|' + start;
    if (!groups.has(key)) { const end = parseHevyDate(r[ci.en]); groups.set(key, { id: uid(), name: r[ci.title] || 'Entreno', start, end: isNaN(end) ? start + 36e5 : end, items: [], imported: true }); }
    const w = groups.get(key), name = (r[ci.ex] || '').trim(); if (!name) return;
    const exId = findEx(name);
    let it = w.items[w.items.length - 1];
    if (!it || it.exId !== exId) { it = { exId, note: ci.note >= 0 ? r[ci.note] || '' : '', sets: [] }; w.items.push(it); }
    it.sets.push({ type: T[(r[ci.type] || 'normal').trim().toLowerCase()] || 'N', kg: num(r[ci.kg]), reps: num(r[ci.reps]), rpe: ci.rpe >= 0 && r[ci.rpe] ? num(r[ci.rpe]) : '' });
  });
  let added = 0, skipped = 0;
  groups.forEach(w => { if (existing.has(Math.round(w.start / 6e4))) { skipped++; return; } w.volume = wVolume(w); db.workouts.push(w); added++; });
  save();
  return { added, skipped, newEx };
}

/* ---------- Eventos ---------- */
document.addEventListener('click', async e => {
  const el = e.target.closest('[data-a]'); if (!el || (el.closest('#modal') && !el.closest('.passthru'))) return;
  const a = el.dataset.a, d = el.dataset, ei = +d.ei, si = +d.si;
  const R = () => db.routines.find(r => r.id === view.dataset.rid);
  if (TACT.has(a)) return trainerAction(a, d, el);
  if (EXT.actions[a]) return EXT.actions[a](d, el);
  switch (a) {
    case 'openW': return go('#/workout/' + d.id);
    case 'openEx': {
      exTab = 'stats';
      const pane = $('#exd');
      if (!MOBILE && pane) { history.replaceState(null, '', '#/ejercicio/' + d.id); pane.innerHTML = exDetail(d.id); document.querySelectorAll('#exl .it').forEach(x => x.classList.toggle('sel', x.dataset.id === d.id)); return; }
      return go('#/ejercicio/' + d.id);
    }
    case 'toggleF': closedF.has(d.v) ? closedF.delete(d.v) : closedF.add(d.v); return route();
    case 'planTab': planTab = d.v; return go(planTab === 'ex' ? '#/ejercicios' : planTab === 'cal' ? '#/calendario' : '#/rutinas');
    case 'newFolder': { const n = ((await askText('Nombre de la carpeta')) || '').trim(); if (!n) return; if (!db.folders.includes(n)) db.folders.push(n); save(); return route(); }
    case 'rMenu': {
      const r = db.routines.find(r => r.id === d.id); if (!r) return;
      const m = modal(`<h2>${esc(r.name)}</h2><div class="list">
        <div class="it" data-x="edit"><i class="ic ic-pencil"></i> <span class="sp">Editar rutina</span></div>
        <div class="it" data-x="dup"><i class="ic ic-copy"></i> <span class="sp">Duplicar rutina</span></div>
        <div class="it" data-x="del" style="color:var(--bad)"><i class="ic ic-trash"></i> <span class="sp">Borrar rutina</span></div></div>`);
      m.addEventListener('click', async ev => {
        const x = ev.target.closest('[data-x]'); if (!x) return; closeModal();
        if (x.dataset.x === 'edit') go('#/rutina/' + r.id);
        if (x.dataset.x === 'dup') { const c = JSON.parse(JSON.stringify(r)); c.id = uid(); c.name = r.name + ' (copia)'; db.routines.push(c); save(); route(); }
        if (x.dataset.x === 'del' && await ask('¿Borrar la rutina?')) { db.routines = db.routines.filter(y => y.id !== r.id); save(); route(); }
      });
      return;
    }
    case 'restoreR': {
      if (!await ask('Se volverán a añadir los ejercicios que falten en Torso A, Torso B y Pierna (lo que hayas cambiado se mantiene). ¿Continuar?')) return;
      const S = seed(), out = [];
      S.routines.forEach(sr => {
        const ids = sr.items.map(i => { const n = S.exercises.find(e => e.id === i.exId).name; return (db.exercises.find(e => e.name === n) || {}).id; });
        let r = db.routines.find(x => x.name === sr.name);
        if (!r) { r = { id: uid(), name: sr.name, folder: sr.folder, items: [] }; db.routines.push(r); }
        const items = sr.items.map((it, k) => r.items.find(x => x.exId === ids[k]) || Object.assign({}, it, { exId: ids[k] })).filter(i => i.exId);
        r.items = [...items, ...r.items.filter(x => !ids.includes(x.exId))];
        out.push(sr.name);
      });
      save(); toast('Rutinas restauradas'); return;
    }
    case 'tec': return go('#/tecnica?ex=' + d.ex);
    case 'delW': if (await ask('¿Borrar este entreno?')) { db.workouts = db.workouts.filter(w => w.id !== d.id); save(); go('#/inicio'); } return;
    case 'repeatW': { const w = db.workouts.find(w => w.id === d.id); return startWorkout(w.name, w.items.map(i => ({ exId: i.exId, sets: i.sets })), w.routineId); }
    case 'emptyW': return startWorkout('Entreno', []);
    case 'fab': return fabSheet();
    case 'shareW': {
      const w = db.workouts.find(w => w.id === d.id); if (!w) return;
      const prs = w.prs || [];
      const t = `${w.name} · ${dur(w.end - w.start)} · ${fW(wVolume(w))}\n` + w.items.map(i => `${exName(i.exId)}: ${i.sets.filter(s => s.type !== 'W').map(s => fmtN(toU(s.kg)) + '×' + num(s.reps)).join(', ')}`).join('\n')
        + (prs.length ? `\nRécords: ${prs.map(p => exName(p.exId) + ' ' + fW(p.v)).join(', ')}` : '');
      try { if (navigator.share) { await navigator.share({ title: w.name, text: t }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
      copyText(t).then(ok => toast(ok ? 'Resumen copiado' : 'No se pudo copiar')); return;
    }
    case 'startR': { const r = db.routines.find(r => r.id === d.id); return startWorkout(r.name, r.items, r.id); }
    case 'newRoutine': { const r = { id: uid(), name: 'Nueva rutina', folder: '', items: [] }; if (d.for) r.forUser = d.for; db.routines.push(r); save(); return go('#/rutina/' + r.id); }
    case 'editR': return go('#/rutina/' + d.id);
    case 'delR': if (await ask('¿Borrar la rutina?')) { const fu = (db.routines.find(r => r.id === d.id) || {}).forUser; db.routines = db.routines.filter(r => r.id !== d.id); save(); go(fu ? '#/cliente/' + fu : '#/rutinas'); } return;
    case 'rUp': case 'rDown': { const r = R(), j = a === 'rUp' ? ei - 1 : ei + 1; if (j < 0 || j >= r.items.length) return; [r.items[ei], r.items[j]] = [r.items[j], r.items[ei]]; save(); return route(); }
    case 'rDel': R().items.splice(ei, 1); save(); return route();
    case 'rAddSet': { const it = R().items[ei], l = it.sets[it.sets.length - 1]; it.sets.push(l ? { type: l.type === 'W' ? 'N' : l.type, kg: l.kg, reps: l.reps } : { type: 'N', kg: '', reps: '' }); save(); return route(); }
    case 'rDelSet': R().items[ei].sets.splice(si, 1); save(); return route();
    case 'rType': { const s = R().items[ei].sets[si]; return pickSetType(s.type, t => { s.type = t; save(); route(); }); }
    case 'rAddEx': { const r = R(); return openPicker(id => askSetup(id, it => { r.items.push(it); save(); route(); })); }
    // entreno activo
    case 'stype': { const s = active.items[ei].sets[si]; return pickSetType(s.type, t => { s.type = t; saveActive(); renderActive(); }); }
    case 'fillPrev': { const p = prevMatch(lastSetsFor(active.items[ei].exId, active.id, active.routineId), active.items[ei].sets, si); if (!p) return; Object.assign(active.items[ei].sets[si], { kg: num(p.kg), reps: num(p.reps) }); saveActive(); return renderActive(); }
    case 'discardModal': closeModal(); return;
    case 'done': return setDone(ei, si, el);
    case 'selSet': SEL[ei] = si; return renderActive();
    case 'fPrev': case 'fNext': active.cur = Math.max(0, Math.min(active.items.length - 1, (active.cur || 0) + (a === 'fNext' ? 1 : -1))); saveActive(); return renderActive();
    case 'fGo': active.cur = +d.v; SEL[+d.v] = null; delete SEL[+d.v]; saveActive(); closeModal(); return renderActive();
    case 'exList': return modal(`<div class="grab"></div><div class="passthru">${exListHtml()}</div>`);
    case 'stepKg': case 'stepReps': {
      const s = active.items[ei].sets[si], inp = view.querySelector(`[data-f=${a === 'stepKg' ? 'kg' : 'reps'}][data-ei="${ei}"][data-si="${si}"]`);
      const base = inp && inp.value !== '' ? num(inp.value) : (inp && inp.placeholder && inp.placeholder !== '—' ? num(inp.placeholder) : 0);
      if (a === 'stepKg') { const v = Math.max(0, Math.round((base + kgStep() * +d.v) * 100) / 100); s.kg = String(Math.round(fromU(v) * 10000) / 10000); if (inp) inp.value = inU(s.kg); }
      else { const v = Math.max(0, base + +d.v); s.reps = v; if (inp) inp.value = v; }
      saveActive(); return refreshActiveStats();
    }
    case 'setRir': { const s = active.items[ei].sets[si]; s.rir = String(s.rir) === d.v ? '' : d.v; saveActive(); el.parentNode.querySelectorAll('span').forEach(x => x.classList.toggle('on', x === el && s.rir !== '')); const r = view.querySelector(`[data-f=rir][data-ei="${ei}"][data-si="${si}"]`); if (r) r.value = s.rir; return; }
    case 'addSet': { const it = active.items[ei], l = it.sets[it.sets.length - 1]; it.sets.push(l ? { type: l.type === 'W' ? 'N' : l.type, kg: l.kg, reps: l.reps, rir: '', done: false } : { type: 'N', kg: '', reps: '', rir: '', done: false }); SEL[ei] = it.sets.length - 1; saveActive(); return renderActive(); }
    case 'delSet': active.items[ei].sets.pop(); delete SEL[ei]; saveActive(); return renderActive();
    case 'addEx': closeModal(); return openPicker(ids => { ids.forEach(id => { const p = lastSetsFor(id, active.id); active.items.push({ exId: id, rest: db.settings.rest, note: '', sets: (p.length ? p : [{}, {}, {}]).map(s => ({ type: s.type || 'N', kg: '', reps: '', rir: '', done: false })) }); }); if (ids.length) active.cur = active.items.length - ids.length; saveActive(); renderActive(); }, { multi: true });
    case 'exMenu': {
      const m = modal(`<h2>${esc(exName(active.items[ei].exId))}</h2><div class="list"><div class="it" data-x="up"><i class="ic ic-up"></i> Mover arriba</div><div class="it" data-x="down"><i class="ic ic-down"></i> Mover abajo</div><div class="it" data-x="rep"><i class="ic ic-swap"></i> Cambiar ejercicio</div><div class="it" data-x="plates"><i class="ic ic-dumbbell"></i> Calculadora de discos</div><div class="it" data-x="warm"><i class="ic ic-timer"></i> Calculadora de calentamiento</div>${hook('exMenu', ei)}<div class="it" data-x="del" style="color:var(--bad)"><i class="ic ic-x"></i> Quitar ejercicio</div></div>`);
      m.addEventListener('click', ev => {
        const x = ev.target.closest('[data-x]'); if (!x) return; const I = active.items;
        if (x.dataset.x === 'up' && ei > 0) [I[ei - 1], I[ei]] = [I[ei], I[ei - 1]];
        if (x.dataset.x === 'down' && ei < I.length - 1) [I[ei + 1], I[ei]] = [I[ei], I[ei + 1]];
        if (x.dataset.x === 'del') { I.splice(ei, 1); delete SEL[ei]; }
        closeModal();
        if (x.dataset.x === 'rep') return openPicker(id => { I[ei].exId = id; saveActive(); renderActive(); });
        if (x.dataset.x === 'plates' || x.dataset.x === 'warm') return calcModal(x.dataset.x, workKg(I[ei]));
        if (EXT.exMenu[x.dataset.x]) return EXT.exMenu[x.dataset.x](ei);
        saveActive(); renderActive();
      });
      return;
    }
    case 'finish': return finishWorkout();
    case 'discard': if (await ask('¿Descartar el entreno? Se perderá lo registrado.')) { active = null; saveActive(); stopRest(); updWbar(); go('#/rutinas'); } return;
    case 'restAdd': restEnd += (+d.v) * 1000; return tickRest();
    case 'restSkip': return stopRest();
    // ejercicios
    case 'exE': exFilter.e = d.v; return renderEjercicios();
    case 'exM': exFilter.m = d.v; return renderEjercicios();
    case 'newEx': return newExercise(ex => go('#/ejercicio/' + ex.id));
    case 'exTab': exTab = d.v; return route();
    case 'exRange': exRange = +d.v; return route();
    case 'delEx': if (await ask('¿Borrar el ejercicio personalizado?')) { db.exercises = db.exercises.filter(x => x.id !== d.id); save(); go('#/ejercicios'); } return;
    // perfil
    case 'pMetric': pMetric = d.v; return route();
    case 'progTab': progTab = d.v; return route();
    case 'cal': { let [y, m] = calM; m += +d.v; if (m < 0) { m = 11; y--; } if (m > 11) { m = 0; y++; } calM = [y, m]; return route(); }
    case 'addMeas': return addMeasure();
    case 'delMeas': if (await ask('¿Borrar esta medida?')) { db.measures = db.measures.filter(m => m.id !== d.id); save(); route(); } return;
    case 'export': return download('entreno-copia-' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify(db));
    case 'import': return pickFile('.json,application/json', async t => {
      try { const n = JSON.parse(t); if (!n.exercises || !n.workouts) throw 0; if (!await ask('Esto reemplaza todos tus datos actuales. ¿Seguir?')) return; db = n; App.db = db; save(); toast('Copia importada'); route(); } catch (e) { toast('Archivo no válido'); }
    });
    case 'hevy': return pickFile('.csv,text/csv', t => {
      try { const r = importHevy(t); toast(`${r.added} entrenos importados${r.skipped ? ', ' + r.skipped + ' ya existían' : ''}`); route(); } catch (e) { toast(e.message || 'No se pudo leer el CSV'); }
    });
    case 'wipe': if (await ask('¿Borrar TODOS los datos? No se puede deshacer.', 'Borrar', true) && await ask('¿Seguro? Se borrarán también de tu cuenta.', 'Borrar', true)) { db = normDb(null); active = null; saveActive(); save(); await loadTrainerRoutines(); toast('Datos borrados'); go('#/inicio'); } return;
  }
});
document.addEventListener('input', e => {
  const el = e.target, d = el.dataset;
  if (d.f && active) {
    const it = active.items[+d.ei];
    if (d.f === 'wname') active.name = el.value;
    else if (d.f === 'note') it.note = el.value;
    else if (d.f === 'rest') it.rest = parseMin(el.value);
    else if (d.f === 'kg') it.sets[+d.si].kg = el.value === '' ? '' : String(Math.round(fromU(el.value) * 10000) / 10000);
    else it.sets[+d.si][d.f] = el.value === '' ? '' : el.value.replace(',', '.');
    saveActive(); if (d.f === 'kg' || d.f === 'reps') refreshActiveStats();
  } else if (d.r) {
    const r = db.routines.find(r => r.id === view.dataset.rid); if (!r) return;
    if (d.r === 'name' || d.r === 'folder' || d.r === 'notes') r[d.r] = el.value;
    else if (d.r === 'cue') r.items[+d.ei].cue = el.value;
    else if (d.r === 'rest') { const it = r.items[+d.ei]; it.rest = el.value === '' ? '' : clampRest(el.value); const hm = document.getElementById('rmin' + d.ei); if (hm) hm.textContent = it.rest === '' ? '' : '= ' + restTxt(it.rest); }
    else if (d.r === 'treps' || d.r === 'trir' || d.r === 'trpe') { const it = r.items[+d.ei]; it.target = it.target || {}; it.target[d.r.slice(1)] = el.value.trim(); }
    else if (d.r === 'kg') r.items[+d.ei].sets[+d.si].kg = el.value === '' ? '' : Math.round(fromU(el.value) * 10000) / 10000;
    else r.items[+d.ei].sets[+d.si][d.r] = el.value === '' ? '' : num(el.value);
    save();
  } else if (d.a === 'howto') { const x = exById(d.id); if (x) { x.howto = el.value; save(); } }
});
document.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.f === 'rest' && active) { const v = parseMin(el.value); active.items[+el.dataset.ei].rest = v; el.value = fmtMin(v); saveActive(); }
  if (el.dataset.a === 'setUnit') { db.settings.unit = el.value === 'lb' ? 'lb' : 'kg'; db.settings.bar = ''; save(); toast('Unidad cambiada'); route(); }
  if (el.dataset.a === 'setBar') { db.settings.bar = num(el.value) || ''; save(); toast('Guardado'); }
  if (el.dataset.a === 'setRest') { db.settings.rest = parseMin(el.value); el.value = fmtMin(db.settings.rest); save(); toast('Guardado'); }
  if (el.dataset.a === 'setRole') api('/admin/users/' + el.dataset.id, { method: 'PUT', body: { role: el.value } }).then(() => { toast('Rol cambiado'); route(); }).catch(err => { toast(err.message); route(); });
});

/* ---------- Cuenta ---------- */
function accountCard() {
  const u = API.user || {};
  return `<div class="card"><h3>Cuenta</h3>
    <div class="row"><div class="av"><i class="ic ic-user"></i></div><div class="sp"><div class="b">${esc(u.name)}</div><div class="sm mut">${esc(u.email)} · ${u.admin ? 'Administrador · ' : ''}${u.role === 'trainer' ? 'Entrenador' : 'Usuario'}</div></div></div>
    ${API.trainers && API.trainers.length ? `<div class="sm mut" style="margin-top:8px">Tu entrenador: ${API.trainers.map(t => esc(t.name)).join(', ')}</div>` : ''}
    <div class="grid2" style="margin-top:10px"><button class="btn-s" data-a="chPass"><i class="ic ic-key"></i> Cambiar contraseña</button><button class="btn-s" data-a="logout"><i class="ic ic-logout"></i> Cerrar sesión</button></div></div>`;
}

/* ---------- Entrenadores ---------- */
const invUrl = c => location.origin + location.pathname + '#/registro?code=' + c;
let cTab = 'hist';
async function renderEntrenadores() {
  setHeader('Entrenadores');
  view.innerHTML = '<div class="empty">Cargando…</div>';
  const lid = view.dataset.ld = uid();
  let users = [], inv = null;
  let openReg = false;
  try { users = (await api('/trainer/users')).users; if (API.user.admin) { inv = await api('/admin/invites'); openReg = !!(await api('/status')).open; } }
  catch (e) { if (view.dataset.ld === lid) view.innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
  if (view.dataset.ld !== lid) return;
  const mine = users.filter(u => u.assigned).sort((a, b) => (b.alerts || 0) - (a.alerts || 0) || (a.last || 0) - (b.last || 0));
  const clientRoutines = id => db.routines.filter(r => r.forUser === id).length;
  const left = `<div class="row" style="margin:4px 0 8px"><h3 class="sp" style="margin:0">Mis usuarios</h3><button class="btn-s" data-a="assignU"><i class="ic ic-plus"></i> Asignar usuario</button></div>
    <div class="card list">${mine.length ? mine.map(u => `<a class="it" href="#/cliente/${u.id}" style="text-decoration:none;color:inherit"><div class="av">${esc(u.name[0] || '?')}</div><div class="sp"><div class="b">${esc(u.name)} ${u.last != null && Date.now() - u.last > 7 * DAY ? '<span class="tag" style="background:#3a1d1d;color:#ff8a80">Inactivo</span>' : u.last ? '<span class="tag" style="background:#173a26;color:#7be495">Activo</span>' : ''}${u.alerts ? ` <span class="tag" style="background:#3a2a10;color:#ffc46b">${u.alerts} aviso${u.alerts > 1 ? 's' : ''}</span>` : ''}</div><div class="sm mut">${u.last ? 'Último entreno ' + fdate(u.last) + ' · ' + (u.week || 0) + ' esta semana' : esc(u.email)} · ${clientRoutines(u.id)} rutinas</div></div><i class="ic ic-back" style="transform:rotate(180deg)"></i></a>`).join('') : '<div class="empty">Aún no tienes usuarios asignados.<br>Pulsa “Asignar usuario”.</div>'}</div>`;
  const invRow = (role, label) => `<div style="margin-bottom:12px"><div class="b sm" style="margin-bottom:4px">${label}</div>
    <div class="row"><input readonly value="${esc(invUrl(inv[role]))}" style="flex:1;min-width:0" data-sel="1">
    <button class="ib" data-a="copyInv" data-v="${esc(invUrl(inv[role]))}" title="Copiar"><i class="ic ic-copy"></i></button>
    ${navigator.share ? `<button class="ib" data-a="shareInv" data-v="${esc(invUrl(inv[role]))}" data-r="${role}" title="Compartir"><i class="ic ic-share"></i></button>` : ''}
    <button class="ib" data-a="regenInv" data-v="${role}" title="Crear link nuevo"><i class="ic ic-undo"></i></button></div></div>`;
  const appUrl = location.origin + location.pathname;
  const right = inv ? `<div class="card"><h3><i class="ic ic-link"></i> Invitar amigos</h3>
      <label class="row sm" style="margin:0 0 10px;cursor:pointer"><span class="sp">Cualquiera con el link de la app puede crear cuenta</span><input type="checkbox" data-a="openReg" ${openReg ? 'checked' : ''} style="width:auto"></label>
      ${openReg ? `<div style="margin-bottom:12px"><div class="b sm" style="margin-bottom:4px">Link de la app</div>
        <div class="row"><input readonly value="${esc(appUrl)}" style="flex:1;min-width:0" data-sel="1">
        <button class="ib" data-a="copyInv" data-v="${esc(appUrl)}" title="Copiar"><i class="ic ic-copy"></i></button>
        ${navigator.share ? `<button class="ib" data-a="shareInv" data-v="${esc(appUrl)}" data-r="user" title="Compartir"><i class="ic ic-share"></i></button>` : ''}</div>
        <div class="xs mut" style="margin-top:4px">Con este link entran los que ya tienen cuenta y se registran los nuevos. Ciérralo cuando estéis todos.</div></div>`
       : invRow('user', 'Link para usuarios')}
      ${invRow('trainer', 'Link para entrenadores')}
      <div class="xs mut">El link de entrenador siempre hace falta para entrar como entrenador. Si creas un link nuevo, el anterior deja de funcionar.</div></div>
    <div class="card"><h3>Todas las cuentas</h3><div class="list">${users.map(u => `<div class="it"><div class="sp"><div class="b sm">${esc(u.name)}</div><div class="xs mut">${esc(u.email)}</div></div>
      <select data-a="setRole" data-id="${esc(u.id)}" style="width:auto;padding:4px 6px"><option value="user" ${u.role === 'user' ? 'selected' : ''}>Usuario</option><option value="trainer" ${u.role === 'trainer' ? 'selected' : ''}>Entrenador</option></select>
      <button class="ib" data-a="adminDel" data-id="${esc(u.id)}" data-v="${esc(u.name)}"><i class="ic ic-trash"></i></button></div>`).join('') || '<div class="empty">Todavía no hay más cuentas</div>'}</div></div>` : '';
  view.innerHTML = MOBILE ? hook('trainerTop') + left + right : cols(hook('trainerTop') + left, right);
}
async function renderCliente(id) {
  setHeader('Usuario', '#/entrenadores');
  view.innerHTML = '<div class="empty">Cargando…</div>';
  const lid = view.dataset.ld = uid();
  let r; try { r = await api('/trainer/clients/' + id); } catch (e) { if (view.dataset.ld === lid) view.innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
  if (view.dataset.ld !== lid) return;
  const u = r.user, d = normDb(r.data ? r.data : null), hasData = !!r.data;
  setHeader(u.name, '#/entrenadores', `<button class="ib" data-a="unassign" data-id="${esc(u.id)}" data-v="${esc(u.name)}" title="Quitar de mis usuarios"><i class="ic ic-x"></i></button>`);
  const xn = exId => (d.exercises.find(e => e.id === exId) || { name: 'Ejercicio' }).name;
  const mineR = db.routines.filter(x => x.forUser === id);
  let h = `<div class="card"><div class="row"><div class="av" style="width:52px;height:52px">${esc(u.name[0] || '?')}</div><div class="sp"><h2 style="margin:0">${esc(u.name)}</h2><div class="sm mut">${esc(u.email)}</div></div></div>
    <div class="stats" style="margin-top:10px"><div><span>Entrenos</span><b>${d.workouts.length}</b></div><div><span>Último</span><b>${d.workouts.length ? fdate(Math.max(...d.workouts.map(w => w.start))) : '—'}</b></div><div><span>Análisis IA</span><b>${d.analyses.length}</b></div></div></div>
    <div class="row" style="margin:14px 0 8px"><h3 class="sp" style="margin:0">Rutinas que le creas</h3><button class="btn-s" data-a="copyR" data-for="${id}"><i class="ic ic-copy"></i> Copiar mía</button><button class="btn-s btn-p" data-a="newRoutine" data-for="${id}"><i class="ic ic-plus"></i> Nueva</button></div>`;
  h += mineR.length ? mineR.map(x => `<div class="card" data-a="editR" data-id="${esc(x.id)}" style="cursor:pointer"><div class="row"><h3 class="sp" style="margin:0">${esc(x.name)}</h3><i class="ic ic-pencil"></i></div><div class="sm mut" style="margin-top:6px">${x.items.map(i => esc(exName(i.exId))).join(', ') || 'Sin ejercicios'}</div></div>`).join('')
    : '<div class="card"><div class="empty" style="padding:14px">Todavía no le has creado rutinas. Le aparecerán en su apartado de Rutinas.</div></div>';
  h += `<div style="margin:16px 0 10px">${[['hist', 'Historial'], ['seg', 'Seguimiento'], ['meas', 'Medidas'], ['fotos', 'Fotos'], ['tec', 'Técnica'], ['rut', 'Sus rutinas']].map(([k, l]) => `<span class="chip ${cTab === k ? 'on' : ''}" data-a="cTab" data-v="${k}">${l}</span>`).join('')}</div>`;
  if (cTab === 'seg' || cTab === 'fotos') h += hook('clienteTab', cTab, u, d, r.hidden || []);
  else if (!hasData) h += '<div class="card"><div class="empty">Este usuario todavía no ha usado la app.</div></div>';
  else if ((r.hidden || []).includes(cTab === 'rut' ? 'hist' : cTab)) h += '<div class="card"><div class="empty">El usuario ha decidido no compartir esta parte contigo.</div></div>';
  else if (cTab === 'hist') {
    const W = d.workouts.slice().sort((a, b) => b.start - a.start).slice(0, 30);
    h += W.length ? W.map(w => `<div class="card"><div class="row"><h3 class="sp" style="margin:0">${esc(w.name)}</h3><span class="xs mut">${fdt(w.start)}</span></div>${hook('clienteW', w, u)}
      <div class="stats" style="margin:6px 0"><div><span>Duración</span><b>${dur(w.end - w.start)}</b></div><div><span>Volumen</span><b>${fW(wVolume(w))}</b></div></div>
      ${w.items.map(i => `<div class="sm" style="margin-top:6px"><b>${esc(xn(i.exId))}</b><div class="mut">${i.sets.filter(s => s.done !== false).map(s => `${s.type === 'W' ? 'C ' : ''}${fW(s.kg || 0)} × ${esc(num(s.reps))}${effTxt(s) ? ' · ' + esc(effTxt(s)) : ''}`).join(' · ') || 'Sin series'}</div>${i.note ? `<div class="xs mut">${esc(i.note)}</div>` : ''}</div>`).join('')}</div>`).join('')
      : '<div class="card"><div class="empty">Sin entrenos todavía</div></div>';
  } else if (cTab === 'meas') {
    const M = d.measures.slice().sort((a, b) => b.date - a.date);
    h += `<div class="card list">${M.map(m => `<div class="it"><span class="sp b sm">${esc(m.type)}</span><b>${esc(fmtN(mV(m.type, m.value)))} ${esc(MEAS_U[m.type] || '')}</b><span class="xs mut" style="margin-left:10px">${fdate(m.date)}</span></div>`).join('') || '<div class="empty">Sin medidas</div>'}</div>`;
  } else if (cTab === 'tec') {
    const A = d.analyses.slice().sort((a, b) => b.date - a.date);
    h += A.length ? A.map(a => `<div class="card"><div class="row">${a.thumb && /^data:image\//.test(a.thumb) ? `<img src="${esc(a.thumb)}" style="width:56px;height:56px;object-fit:cover;border-radius:8px">` : '<div class="av"><i class="ic ic-video"></i></div>'}
      <div class="sp"><div class="b">${esc(xn(a.exId))}</div><div class="xs mut">${fdt(a.date)} · ${esc(a.reps)} reps</div></div><b style="font-size:20px">${esc(a.score)}/10</b></div>${hook('clienteA', a, u)}
      ${(a.issues || []).map(i => `<div class="sm" style="margin-top:6px"><b>${esc(i.title)}</b> <span class="mut">${esc(i.detail || '')}</span></div>`).join('')}</div>`).join('')
      : '<div class="card"><div class="empty">Sin análisis de técnica</div></div>';
  } else {
    const R = d.routines.filter(x => !x.forUser);
    h += R.length ? R.map(x => `<div class="card"><h3 style="margin:0">${esc(x.name)}</h3><div class="sm mut" style="margin-top:6px">${x.items.map(i => esc(xn(i.exId)) + ` (${i.sets.length})`).join(', ') || 'Sin ejercicios'}</div></div>`).join('')
      : '<div class="card"><div class="empty">No tiene rutinas propias</div></div>';
  }
  view.innerHTML = h;
}
// Copia al portapapeles: primero el método clásico (síncrono, funciona en iPhone y navegadores integrados), luego la API moderna
async function copyText(t) {
  const ta = document.createElement('textarea'); ta.value = t; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px';
  document.body.appendChild(ta); ta.focus(); ta.select(); ta.setSelectionRange(0, t.length);
  let ok = false; try { ok = document.execCommand('copy'); } catch (e) {}
  ta.remove();
  if (ok) return true;
  try { await navigator.clipboard.writeText(t); return true; } catch (e) { return false; }
}
const TACT = new Set(['copyInv', 'shareInv', 'regenInv', 'openReg', 'adminDel', 'assignU', 'unassign', 'cTab', 'copyR', 'logout', 'chPass']);
async function trainerAction(a, d, el) {
  switch (a) {
    case 'copyInv': copyText(d.v).then(ok => toast(ok ? 'Link copiado' : 'No se pudo copiar; mantén pulsado el link para copiarlo')); return true;
    case 'shareInv': try { await navigator.share({ title: 'Entreno', text: d.r === 'trainer' ? 'Únete a Entreno como entrenador' : 'Únete a Entreno', url: d.v }); } catch (e) {} return true;
    case 'openReg': try { await api('/admin/open', { method: 'POST', body: { open: el.checked ? 1 : 0 } }); toast(el.checked ? 'Cualquiera con el link puede registrarse' : 'Registro cerrado: ahora hace falta invitación'); } catch (e) { toast(e.message); } route(); return true;
    case 'regenInv': if (await ask('¿Crear un link nuevo? El link anterior dejará de funcionar.')) { try { await api('/admin/invites/' + d.v, { method: 'POST' }); toast('Link nuevo creado'); } catch (e) { toast(e.message); } route(); } return true;
    case 'adminDel': if (await ask(`¿Borrar la cuenta de ${d.v} y todos sus datos? No se puede deshacer.`, 'Borrar', true)) { try { await api('/admin/users/' + d.id, { method: 'DELETE' }); toast('Cuenta borrada'); } catch (e) { toast(e.message); } route(); } return true;
    case 'assignU': {
      let users; try { users = (await api('/trainer/users')).users.filter(u => !u.assigned); } catch (e) { toast(e.message); return true; }
      const m = modal(`<div class="row"><h2 class="sp">Asignar usuario</h2><button class="ib" data-x="close"><i class="ic ic-x"></i></button></div>
        <div class="list">${users.map(u => `<div class="it" data-x="pick" data-id="${esc(u.id)}" style="cursor:pointer"><div class="av">${esc(u.name[0] || '?')}</div><div class="sp"><div class="b">${esc(u.name)}</div><div class="sm mut">${esc(u.email)}${u.role === 'trainer' ? ' · Entrenador' : ''}</div></div></div>`).join('') || '<div class="empty">No hay usuarios sin asignar. Invítalos con el link de usuarios.</div>'}</div>`);
      m.onclick = async ev => { const x = ev.target.closest('[data-x]'); if (!x) return; if (x.dataset.x === 'close') return closeModal();
        if (x.dataset.x === 'pick') { try { await api('/trainer/assign', { method: 'POST', body: { userId: x.dataset.id } }); closeModal(); toast('Usuario asignado'); route(); } catch (e) { toast(e.message); } } };
      return true;
    }
    case 'unassign': if (await ask(`¿Quitar a ${d.v} de tus usuarios? Dejará de ver las rutinas que le has creado.`, 'Quitar', true)) { try { await api('/trainer/assign/' + d.id, { method: 'DELETE' }); go('#/entrenadores'); } catch (e) { toast(e.message); } } return true;
    case 'cTab': cTab = d.v; route(); return true;
    case 'copyR': {
      const own = db.routines.filter(r => !r.forUser && !r.remote);
      const m = modal(`<div class="row"><h2 class="sp">Copiar una de mis rutinas</h2><button class="ib" data-x="close"><i class="ic ic-x"></i></button></div>
        <div class="list">${own.map(r => `<div class="it" data-x="pick" data-id="${esc(r.id)}" style="cursor:pointer"><i class="ic ic-clipboard"></i><span class="sp b">${esc(r.name)}</span><span class="xs mut">${r.items.length} ej.</span></div>`).join('') || '<div class="empty">No tienes rutinas propias</div>'}</div>`);
      m.onclick = ev => { const x = ev.target.closest('[data-x]'); if (!x) return; if (x.dataset.x === 'close') return closeModal();
        const src = db.routines.find(r => r.id === x.dataset.id); if (!src) return;
        const c = JSON.parse(JSON.stringify(src)); c.id = uid(); c.forUser = d.for; c.folder = ''; db.routines.push(c); save(); closeModal(); toast('Rutina copiada'); go('#/rutina/' + c.id); };
      return true;
    }
    case 'logout': if (await ask('¿Cerrar sesión?')) { clearTimeout(syncT); if (localStorage.getItem('entreno-dirty')) await pushData(); try { await api('/logout', { method: 'POST' }); } catch (e) {} logoutLocal(); location.hash = '#/inicio'; } return true;
    case 'chPass': {
      const m = modal(`<h2>Cambiar contraseña</h2><label class="sm mut">Contraseña actual</label><input type="password" id="op" autocomplete="current-password"><label class="sm mut">Nueva contraseña (mínimo 8 caracteres)</label><input type="password" id="np" autocomplete="new-password">
        <div class="grid2" style="margin-top:12px"><button class="btn" data-x="close">Cancelar</button><button class="btn btn-p" data-x="ok">Guardar</button></div>`);
      m.onclick = async ev => { const x = ev.target.closest('[data-x]'); if (!x) return; if (x.dataset.x === 'close') return closeModal();
        try { await api('/password', { method: 'POST', body: { old: $('#op', m).value, pass: $('#np', m).value } }); closeModal(); toast('Contraseña cambiada'); } catch (e) { toast(e.message); } };
      return true;
    }
  }
  return false;
}

/* ---------- Router ---------- */
function route() {
  if (!API.user) return renderAuth();
  const hash = location.hash || '#/inicio';
  const [path, qs] = hash.slice(1).split('?');
  const parts = path.split('/').filter(Boolean);
  const params = Object.fromEntries(new URLSearchParams(qs || ''));
  const top = parts[0] || 'inicio';
  const navMap = MOBILE
    ? { inicio: 'inicio', workout: 'progreso', rutinas: 'rutinas', rutina: 'rutinas', entreno: 'rutinas', tecnica: 'rutinas', perfil: 'perfil', ejercicios: 'rutinas', ejercicio: 'rutinas', progreso: 'progreso', estadisticas: 'progreso', medidas: 'progreso', calendario: 'rutinas', ajustes: 'perfil', entrenadores: 'perfil', cliente: 'perfil' }
    : { inicio: 'inicio', workout: 'progreso', rutinas: 'rutinas', rutina: 'rutinas', entreno: 'rutinas', tecnica: 'tecnica', perfil: 'perfil', ejercicios: 'ejercicios', ejercicio: 'ejercicios', progreso: 'progreso', estadisticas: 'progreso', medidas: 'progreso', calendario: 'rutinas', ajustes: 'ajustes', entrenadores: 'entrenadores', cliente: 'entrenadores' };
  document.querySelectorAll('#nav a, #side a').forEach(a => a.classList.toggle('on', a.dataset.n === (navMap[top] || EXT.nav[top])));
  delete view.dataset.rid; delete view.dataset.ld; view.onclick = null;
  if (window.Tecnica && window.Tecnica.leave) window.Tecnica.leave();
  if (view._leave) { try { view._leave(); } catch (e) {} view._leave = null; }
  closeModal();
  try {
    switch (top) {
      case 'inicio': renderInicio(); break;
      case 'workout': renderWorkout(parts[1]); break;
      case 'rutinas': renderRutinas('rut'); break;
      case 'rutina': renderRutina(parts[1]); break;
      case 'entreno': renderActive(); break;
      case 'ejercicios': renderEjercicios(); break;
      case 'ejercicio': renderEjercicio(parts[1]); break;
      case 'tecnica': setHeader(parts[1] ? 'Análisis de técnica' : 'Técnica IA', parts[1] ? '#/tecnica' : false); if (window.Tecnica) window.Tecnica.render(view, { id: parts[1], ex: params.ex }); else view.innerHTML = '<div class="empty">Cargando…</div>'; break;
      case 'perfil': renderPerfil(); break;
      case 'entrenadores': isTrainer() ? renderEntrenadores() : renderInicio(); break;
      case 'cliente': isTrainer() ? renderCliente(parts[1]) : renderInicio(); break;
      case 'progreso': renderProgreso(params); break;
      case 'calendario': if (MOBILE) { renderRutinas('cal'); break; }
      case 'estadisticas': case 'medidas': case 'ajustes': renderSub(top); break;
      default: if (EXT.routes[top]) EXT.routes[top](parts, params); else renderInicio();
    }
  } catch (err) { console.error(err); view.innerHTML = `<div class="empty">Error: ${esc(err.message)}</div>`; }
  if (top !== 'entreno') window.scrollTo(0, 0);
  updWbar();
}
window.addEventListener('hashchange', () => { if (!API.user) { if (booted) renderAuth(); return; } route(); });

window.App = { ask, askText, get db() { return db; }, set db(v) { db = v; }, save, exById, exName, toast, go, openPicker, setHeader, modal, closeModal, lineChart, esc, fdate, fdt, uid, MUSCLES, EQUIP, parseCSV, importHevy, parseHevyDate, route,
  EXT, hook, on, api, get API() { return API; }, isTrainer, meName, sortedW, wVolume, wReps, setsVol, e1rm, fW, U, toU, fromU, inU, num, fmtN, dur, clock, weekStart, DAY, barChart, thumb, startWorkout,
  get active() { return active; }, saveActive, renderActive, findPRs, prevSession, copyText, parseMin, fmtMin, restTxt, lastSetsFor, targetLine, setLabel, cols, get MOBILE() { return MOBILE; }, view, normDb,
  exSessions, pushData, loadTrainerRoutines, effTxt, $, parseQuick, askSetup, clampRest, diffTxt, pct, workoutCard };
let booted = false; const start = () => { if (!booted) { booted = true; boot(); } };
document.addEventListener('DOMContentLoaded', start);
if (document.readyState !== 'loading') setTimeout(start, 0);
})();

// Fallback de imágenes y selección de inputs sin atributos inline (lo exige la CSP)
document.addEventListener('error', e => { const t = e.target; if (!t || t.tagName !== 'IMG' || !t.dataset.fb) return;
  if (t.dataset.fb === '1') window.exImgFallback && window.exImgFallback(t); else if (t.dataset.fb === 'p') t.parentNode && t.parentNode.remove(); else t.remove(); }, true);
document.addEventListener('click', e => { const t = e.target.closest && e.target.closest('input[data-sel]'); if (t) t.select(); });
// Service worker: busca versión nueva al volver a la app y, cuando llega, recarga para no mezclar archivos viejos y nuevos
if ('serviceWorker' in navigator) {
  const SW = navigator.serviceWorker; let had = !!SW.controller, swNew = false;
  const busy = () => !!document.getElementById('modal') || /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '');
  const swReload = () => { if (swNew && !busy()) { swNew = false; location.reload(); } };
  SW.register('sw.js').then(reg => document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { reg.update().catch(() => {}); swReload(); } })).catch(() => {});
  SW.addEventListener('controllerchange', () => { if (had) { swNew = true; swReload(); } had = true; }); // el primer cambio es la instalación inicial, no una versión nueva
  window.addEventListener('hashchange', swReload);
}
