// Servidor de Entreno: archivos de la app + API de cuentas, roles, invitaciones y datos.
// Sin dependencias: Node 22+ (node:sqlite).
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');

const PORT = +process.env.PORT || 80;
const PUB = process.env.PUBLIC_DIR || path.join(__dirname, 'public');
const DATA_DIR = process.env.DATA_DIR || '/data';
fs.mkdirSync(DATA_DIR, { recursive: true });
const sql = new DatabaseSync(path.join(DATA_DIR, 'entreno.db'));
sql.exec(`PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL, pass TEXT NOT NULL, role TEXT NOT NULL, admin INTEGER DEFAULT 0, created INTEGER);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id TEXT NOT NULL, created INTEGER);
CREATE TABLE IF NOT EXISTS data(user_id TEXT PRIMARY KEY, json TEXT, updated INTEGER);
CREATE TABLE IF NOT EXISTS invites(role TEXT PRIMARY KEY, code TEXT UNIQUE NOT NULL);
CREATE TABLE IF NOT EXISTS assignments(trainer_id TEXT NOT NULL, user_id TEXT NOT NULL, PRIMARY KEY(trainer_id, user_id));
CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY AUTOINCREMENT, from_id TEXT NOT NULL, to_id TEXT NOT NULL, kind TEXT NOT NULL, ref TEXT, body TEXT, created INTEGER, read INTEGER DEFAULT 0);
CREATE INDEX IF NOT EXISTS ev_to ON events(to_id, created);
CREATE INDEX IF NOT EXISTS ev_from ON events(from_id, created);
CREATE TABLE IF NOT EXISTS photos(id TEXT PRIMARY KEY, user_id TEXT NOT NULL, date INTEGER, pose TEXT, data TEXT, created INTEGER);
CREATE INDEX IF NOT EXISTS ph_user ON photos(user_id, date);
CREATE TABLE IF NOT EXISTS follows(follower TEXT NOT NULL, followee TEXT NOT NULL, PRIMARY KEY(follower, followee));`);

const rid = (n = 12) => crypto.randomBytes(n).toString('base64url');
const hash = (p, salt = rid(12)) => salt + ':' + crypto.scryptSync(p, salt, 32).toString('hex');
const check = (p, h) => { const [salt, k] = h.split(':'); const a = Buffer.from(crypto.scryptSync(p, salt, 32).toString('hex')), b = Buffer.from(k); return a.length === b.length && crypto.timingSafeEqual(a, b); };
const pub = u => u && { id: u.id, email: u.email, name: u.name, role: u.role, admin: !!u.admin };
const q1 = (s, ...a) => sql.prepare(s).get(...a);
const qa = (s, ...a) => sql.prepare(s).all(...a);
const run = (s, ...a) => sql.prepare(s).run(...a);
for (const r of ['user', 'trainer']) if (!q1('SELECT 1 FROM invites WHERE role=?', r)) run('INSERT INTO invites(role,code) VALUES(?,?)', r, rid(9));

const fails = new Map(); // límite de intentos de login por IP real y por email
const limited = k => { const f = fails.get(k); return f && f.n >= 10 && Date.now() - f.t < 10 * 60e3; };
const fail = k => { const f = fails.get(k) || { n: 0, t: Date.now() }; if (Date.now() - f.t > 10 * 60e3) { f.n = 0; f.t = Date.now(); } f.n++; fails.set(k, f); if (fails.size > 5000) fails.clear(); };
// Detrás del proxy de Easypanel la IP del socket es la del proxy: la real es la última de X-Forwarded-For (la añade el proxy)
const clientIp = req => { const x = String(req.headers['x-forwarded-for'] || '').split(',').map(v => v.trim()).filter(Boolean); return x.length ? x[x.length - 1] : req.socket.remoteAddress; };
const SESSION_MS = 180 * 864e5;
const DUMMY = hash('x'); // para que el login tarde lo mismo exista o no el email
// Limpia datos que se enseñan a otra cuenta (entrenador <-> usuario): números como números, ids sin caracteres raros
const NUMK = new Set(['kg', 'reps', 'rpe', 'rir', 'score', 'value', 'rest', 'date', 'start', 'end', 'tkg', 'treps', 'created', 'updated', 'points', 'records', 'volume', 'lvl', 'sleep', 'energy']);
const IDK = new Set(['id', 'exId', 'forUser', 'routineId', 'ss']);
function clean(v, k) {
  if (Array.isArray(v)) return v.map(x => clean(x));
  if (v && typeof v === 'object') { const o = {}; for (const [kk, x] of Object.entries(v)) o[kk] = clean(x, kk); return o; }
  if (typeof v !== 'string') return v;
  if (NUMK.has(k)) return v.replace(/[^0-9.,:\- ]/g, '').slice(0, 20);
  if (IDK.has(k)) return v.replace(/[^\w-]/g, '').slice(0, 64);
  if (k === 'type') return v.replace(/[^\w]/g, '').slice(0, 10);
  if (k === 'thumb') return /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v) ? v : '';
  return v;
}

const CSP = ["default-src 'self'", "script-src 'self' https://cdn.jsdelivr.net 'wasm-unsafe-eval'", "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://cdn.jsdelivr.net https://raw.githubusercontent.com", "media-src 'self' blob:", "worker-src 'self' blob:",
  "connect-src 'self' https://cdn.jsdelivr.net https://storage.googleapis.com", "object-src 'none'", "base-uri 'none'", "frame-ancestors 'none'", "form-action 'self'"].join('; ');
const SEC = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY', 'Strict-Transport-Security': 'max-age=31536000' };
function send(res, code, obj) { const b = JSON.stringify(obj); res.writeHead(code, Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, SEC)); res.end(b); }
function body(req, max = 30e6) {
  return new Promise((ok, ko) => { let n = 0; const c = []; req.on('data', d => { n += d.length; if (n > max) { ko(new Error('big')); req.destroy(); } else c.push(d); });
    req.on('end', () => { try { ok(c.length ? JSON.parse(Buffer.concat(c).toString('utf8')) : {}); } catch (e) { ko(e); } }); req.on('error', ko); });
}
const userOf = req => { const t = (req.headers.authorization || '').replace(/^Bearer /, ''); if (!t) return null; const s = q1('SELECT user_id, created FROM sessions WHERE token=?', t); if (!s) return null;
  if (Date.now() - (s.created || 0) > SESSION_MS) { run('DELETE FROM sessions WHERE token=?', t); return null; } return q1('SELECT * FROM users WHERE id=?', s.user_id); };
const assigned = (tid, uid) => !!q1('SELECT 1 FROM assignments WHERE trainer_id=? AND user_id=?', tid, uid);
const blob = id => { const r = q1('SELECT json FROM data WHERE user_id=?', id); try { return r && r.json ? JSON.parse(r.json) : null; } catch (e) { return null; } };
const newSession = u => { const token = rid(24); run('INSERT INTO sessions(token,user_id,created) VALUES(?,?,?)', token, u.id, Date.now()); return token; };

// Privacidad: lo que el usuario comparte con su entrenador (por defecto todo) y si comparte su actividad con amigos
const settingsOf = d => (d && d.settings) || {};
const shareOf = d => Object.assign({ hist: true, meas: true, tec: true, fotos: true }, settingsOf(d).share || {});
const linked = (a, b) => assigned(a, b) || assigned(b, a);
const isPublic = id => !!settingsOf(blob(id)).public;
const wPts = w => +w.points || (10 + (w.items || []).reduce((a, i) => a + (i.sets || []).filter(s => s.type !== 'W').length, 0));
const wSum = (w, d) => { const ex = {}; ((d && d.exercises) || []).forEach(e => ex[e.id] = e.name);
  return clean({ id: w.id, name: String(w.name || 'Entreno').slice(0, 80), start: +w.start || 0, end: +w.end || 0, volume: +w.volume || 0, records: +w.records || 0, points: wPts(w), ex: (w.items || []).slice(0, 4).map(i => String(ex[i.exId] || 'Ejercicio').slice(0, 60)) }); };
const EV_KINDS = new Set(['comment', 'note', 'alert', 'checkin_req', 'checkin', 'like']);

// Rutinas que los entrenadores han creado para este usuario (se leen del dato del entrenador)
function trainerRoutines(uid) {
  return qa('SELECT u.id, u.name FROM assignments a JOIN users u ON u.id=a.trainer_id WHERE a.user_id=?', uid).map(t => {
    const d = blob(t.id) || {}; const ex = {}; (d.exercises || []).forEach(e => ex[e.id] = e);
    const routines = (d.routines || []).filter(r => r.forUser === uid).map(r => ({ id: r.id, name: r.name, notes: r.notes || '',
      items: (r.items || []).map(i => Object.assign({}, i, { exName: (ex[i.exId] || {}).name || 'Ejercicio', exMuscle: (ex[i.exId] || {}).muscle || '', exEquip: (ex[i.exId] || {}).equip || '' })) }));
    return { trainerId: t.id, trainerName: t.name, routines: clean(routines) };
  });
}

async function api(req, res, p) {
  const m = req.method, ip = clientIp(req);
  if (p === '/api/status' && m === 'GET') return send(res, 200, { hasUsers: !!q1('SELECT 1 FROM users LIMIT 1') });
  if (p === '/api/invite-info' && m === 'GET') { const code = new URL(req.url, 'http://x').searchParams.get('code'); const i = code && q1('SELECT role FROM invites WHERE code=?', code); return send(res, i ? 200 : 404, i ? { role: i.role } : { error: 'El link de invitación no es válido' }); }
  if (p === '/api/register' && m === 'POST') {
    if (limited(ip)) return send(res, 429, { error: 'Demasiados intentos. Espera unos minutos.' });
    const b = await body(req, 16e3); const email = String(b.email || '').trim().toLowerCase(), name = String(b.name || '').trim().slice(0, 40), pass = String(b.pass || '');
    if (!/^\S+@\S+\.\S+$/.test(email)) return send(res, 400, { error: 'Email no válido' });
    if (!name) return send(res, 400, { error: 'Pon tu nombre' });
    if (pass.length < 6) return send(res, 400, { error: 'La contraseña debe tener al menos 6 caracteres' });
    const first = !q1('SELECT 1 FROM users LIMIT 1');
    let role = 'user';
    if (!first) { const i = q1('SELECT role FROM invites WHERE code=?', String(b.code || '')); if (!i) { fail(ip); return send(res, 403, { error: 'Necesitas un link de invitación válido' }); } role = i.role; }
    else role = 'trainer';
    if (q1('SELECT 1 FROM users WHERE email=?', email)) return send(res, 409, { error: 'Ya existe una cuenta con ese email' });
    const u = { id: rid(9), email, name, pass: hash(pass), role, admin: first ? 1 : 0, created: Date.now() };
    run('INSERT INTO users(id,email,name,pass,role,admin,created) VALUES(?,?,?,?,?,?,?)', u.id, u.email, u.name, u.pass, u.role, u.admin, u.created);
    return send(res, 200, { token: newSession(u), user: pub(u) });
  }
  if (p === '/api/login' && m === 'POST') {
    const b = await body(req, 16e3); const email = String(b.email || '').trim().toLowerCase();
    if (limited(ip) || limited('e:' + email)) return send(res, 429, { error: 'Demasiados intentos. Espera unos minutos.' });
    const u = q1('SELECT * FROM users WHERE email=?', email);
    const good = check(String(b.pass || ''), u ? u.pass : DUMMY) && !!u;
    if (!good) { fail(ip); fail('e:' + email); return send(res, 401, { error: 'Email o contraseña incorrectos' }); }
    return send(res, 200, { token: newSession(u), user: pub(u) });
  }
  const me = userOf(req); let mm0;
  if (!me) return send(res, 401, { error: 'Sesión caducada, vuelve a entrar' });
  const trainer = me.role === 'trainer', admin = !!me.admin;
  if (p === '/api/logout' && m === 'POST') { run('DELETE FROM sessions WHERE token=?', (req.headers.authorization || '').slice(7)); return send(res, 200, { ok: 1 }); }
  if (p === '/api/me' && m === 'GET') return send(res, 200, { user: pub(me), trainers: qa('SELECT u.id,u.name FROM assignments a JOIN users u ON u.id=a.trainer_id WHERE a.user_id=?', me.id) });
  if (p === '/api/password' && m === 'POST') { const b = await body(req); if (!check(String(b.old || ''), me.pass)) return send(res, 400, { error: 'La contraseña actual no es correcta' }); if (String(b.pass || '').length < 6) return send(res, 400, { error: 'Mínimo 6 caracteres' }); run('UPDATE users SET pass=? WHERE id=?', hash(String(b.pass)), me.id); run('DELETE FROM sessions WHERE user_id=? AND token<>?', me.id, (req.headers.authorization || '').slice(7)); return send(res, 200, { ok: 1 }); }
  if (p === '/api/data' && m === 'GET') { const r = q1('SELECT json,updated FROM data WHERE user_id=?', me.id); return send(res, 200, { data: r && r.json ? JSON.parse(r.json) : null, updated: r ? r.updated : 0 }); }
  if (p === '/api/data' && m === 'PUT') { const b = await body(req); if (!b.data || typeof b.data !== 'object') return send(res, 400, { error: 'Datos no válidos' }); const now = Date.now();
    run('INSERT INTO data(user_id,json,updated) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET json=excluded.json, updated=excluded.updated', me.id, JSON.stringify(b.data), now); return send(res, 200, { updated: now }); }
  if (p === '/api/my-routines' && m === 'GET') return send(res, 200, { trainers: trainerRoutines(me.id) });

  // Avisos entre entrenador y usuario, y "me gusta" entre amigos
  if (p === '/api/events' && m === 'GET') {
    const L = qa('SELECT * FROM events WHERE to_id=? OR from_id=? ORDER BY created DESC LIMIT 300', me.id, me.id);
    const ids = new Set(); L.forEach(e => { ids.add(e.from_id); ids.add(e.to_id); }); const names = {};
    ids.forEach(id => { const u = q1('SELECT name FROM users WHERE id=?', id); if (u) names[id] = u.name; });
    return send(res, 200, { events: L.map(e => ({ id: e.id, from_id: e.from_id, to_id: e.to_id, kind: e.kind, ref: e.ref, created: e.created, read: e.read, body: (() => { try { return JSON.parse(e.body || '{}'); } catch (x) { return {}; } })() })), names });
  }
  if (p === '/api/events' && m === 'POST') {
    const b = await body(req, 16e3), to = String(b.to || ''), kind = String(b.kind || ''), ref = String(b.ref || '').slice(0, 80);
    if (!EV_KINDS.has(kind)) return send(res, 400, { error: 'Tipo no válido' });
    if (!/^[\w:-]*$/.test(ref)) return send(res, 400, { error: 'Referencia no válida' });
    if (!to || to === me.id || !q1('SELECT 1 FROM users WHERE id=?', to)) return send(res, 404, { error: 'Usuario no encontrado' });
    const ok = kind === 'checkin_req' ? assigned(me.id, to) : kind === 'checkin' ? assigned(to, me.id) : kind === 'like' ? (!!q1('SELECT 1 FROM follows WHERE follower=? AND followee=?', me.id, to) && isPublic(to)) : linked(me.id, to);
    if (!ok) return send(res, 403, { error: 'No puedes enviar esto a ese usuario' });
    if (q1('SELECT COUNT(*) n FROM events WHERE from_id=? AND created>?', me.id, Date.now() - 36e5).n > 200) return send(res, 429, { error: 'Demasiados avisos seguidos' });
    if (kind === 'like' && q1('SELECT 1 FROM events WHERE from_id=? AND kind=? AND ref=?', me.id, 'like', ref)) return send(res, 200, { ok: 1 });
    const bj = JSON.stringify(clean(b.body && typeof b.body === 'object' ? b.body : {})); if (bj.length > 4000) return send(res, 400, { error: 'Texto demasiado largo' });
    const r = run('INSERT INTO events(from_id,to_id,kind,ref,body,created) VALUES(?,?,?,?,?,?)', me.id, to, kind, ref, bj, Date.now());
    return send(res, 200, { id: Number(r.lastInsertRowid) });
  }
  if (p === '/api/events/read' && m === 'POST') { const b = await body(req, 16e3); (Array.isArray(b.ids) ? b.ids : []).slice(0, 500).forEach(id => run('UPDATE events SET read=1 WHERE id=? AND to_id=?', +id, me.id)); return send(res, 200, { ok: 1 }); }
  // Fotos de progreso (en el servidor, no en el móvil)
  if (p === '/api/photos' && m === 'GET') return send(res, 200, { photos: qa('SELECT id,date,pose,data FROM photos WHERE user_id=? ORDER BY date DESC', me.id) });
  if (p === '/api/photos' && m === 'POST') {
    const b = await body(req, 2e6), data = String(b.data || '');
    if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(data) || data.length > 1.2e6) return send(res, 400, { error: 'Imagen no válida o demasiado grande' });
    if (q1('SELECT COUNT(*) n FROM photos WHERE user_id=?', me.id).n >= 300) return send(res, 400, { error: 'Has llegado al máximo de 300 fotos' });
    const id = rid(9); run('INSERT INTO photos(id,user_id,date,pose,data,created) VALUES(?,?,?,?,?,?)', id, me.id, +b.date || Date.now(), ['frente', 'perfil', 'espalda'].includes(b.pose) ? b.pose : 'frente', data, Date.now());
    return send(res, 200, { id });
  }
  if ((mm0 = p.match(/^\/api\/photos\/([\w-]+)$/)) && m === 'DELETE') { run('DELETE FROM photos WHERE id=? AND user_id=?', mm0[1], me.id); return send(res, 200, { ok: 1 }); }
  // Comunidad: seguir a amigos, actividad y ranking semanal
  if (p === '/api/community' && m === 'GET') {
    const ws = +new URL(req.url, 'http://x').searchParams.get('ws') || Date.now() - 7 * 864e5;
    const fol = new Set(qa('SELECT followee FROM follows WHERE follower=?', me.id).map(r => r.followee));
    const users = qa('SELECT id,name FROM users WHERE id<>? ORDER BY name', me.id).map(u => ({ id: u.id, name: u.name, public: isPublic(u.id), following: fol.has(u.id) }));
    const who = [{ id: me.id, name: me.name }].concat(users.filter(u => u.following && u.public));
    const feed = [], rank = [];
    who.forEach(u => { const d = blob(u.id) || {}; const W = (d.workouts || []).filter(w => w && w.start).sort((a, b) => b.start - a.start);
      W.slice(0, 10).forEach(w => feed.push({ uid: u.id, name: u.name, w: wSum(w, d) }));
      const wk = W.filter(w => w.start >= ws); rank.push({ uid: u.id, name: u.name, pts: wk.reduce((a, w) => a + wPts(w), 0), n: wk.length }); });
    feed.sort((a, b) => b.w.start - a.w.start); const F = feed.slice(0, 40);
    F.forEach(f => { const ref = 'w:' + f.w.id; f.likes = q1('SELECT COUNT(*) n FROM events WHERE kind=? AND ref=? AND to_id=?', 'like', ref, f.uid).n; f.liked = !!q1('SELECT 1 FROM events WHERE kind=? AND ref=? AND from_id=?', 'like', ref, me.id); });
    return send(res, 200, { users, feed: F, rank: rank.sort((a, b) => b.pts - a.pts) });
  }
  if ((mm0 = p.match(/^\/api\/follow\/([\w-]+)$/))) {
    if (m === 'POST') { if (mm0[1] === me.id || !q1('SELECT 1 FROM users WHERE id=?', mm0[1])) return send(res, 404, { error: 'Usuario no encontrado' }); if (!isPublic(mm0[1])) return send(res, 403, { error: 'Esa persona no comparte sus entrenos' }); run('INSERT OR IGNORE INTO follows(follower,followee) VALUES(?,?)', me.id, mm0[1]); return send(res, 200, { ok: 1 }); }
    if (m === 'DELETE') { run('DELETE FROM follows WHERE follower=? AND followee=?', me.id, mm0[1]); return send(res, 200, { ok: 1 }); }
  }

  // Entrenadores
  if (p.startsWith('/api/trainer/') && !trainer) return send(res, 403, { error: 'Solo para entrenadores' });
  if (p === '/api/trainer/users' && m === 'GET') {
    const mine = new Set(qa('SELECT user_id FROM assignments WHERE trainer_id=?', me.id).map(r => r.user_id));
    return send(res, 200, { users: qa('SELECT * FROM users WHERE id<>? ORDER BY name', me.id).map(u => {
      const o = Object.assign(pub(u), { assigned: mine.has(u.id) }); if (!o.assigned) return o;
      const d = blob(u.id); o.alerts = q1('SELECT COUNT(*) n FROM events WHERE to_id=? AND from_id=? AND read=0 AND kind IN (\'alert\',\'checkin\',\'comment\',\'note\')', me.id, u.id).n;
      if (d && shareOf(d).hist) { const W = (d.workouts || []).map(w => +w.start || 0); o.last = W.length ? Math.max(...W) : null; o.week = W.filter(t => t > Date.now() - 7 * 864e5).length; }
      return o; }) });
  }
  if (p === '/api/trainer/assign' && m === 'POST') { const b = await body(req); if (!q1('SELECT 1 FROM users WHERE id=?', String(b.userId))) return send(res, 404, { error: 'Usuario no encontrado' }); run('INSERT OR IGNORE INTO assignments(trainer_id,user_id) VALUES(?,?)', me.id, String(b.userId)); return send(res, 200, { ok: 1 }); }
  let mm;
  if ((mm = p.match(/^\/api\/trainer\/assign\/([\w-]+)$/)) && m === 'DELETE') { run('DELETE FROM assignments WHERE trainer_id=? AND user_id=?', me.id, mm[1]); return send(res, 200, { ok: 1 }); }
  if ((mm = p.match(/^\/api\/trainer\/clients\/([\w-]+)$/)) && m === 'GET') {
    if (!assigned(me.id, mm[1])) return send(res, 403, { error: 'Este usuario no está asignado a ti' });
    const u = q1('SELECT * FROM users WHERE id=?', mm[1]); const bd = blob(mm[1]); if (!bd) return send(res, 200, { user: pub(u), data: null, hidden: [] });
    const sh = shareOf(bd), hidden = Object.keys(sh).filter(k => !sh[k]), d = clean(bd);
    if (!sh.hist) { d.workouts = []; d.routines = []; } if (!sh.meas) d.measures = []; if (!sh.tec) d.analyses = [];
    return send(res, 200, { user: pub(u), data: d, hidden });
  }
  if ((mm = p.match(/^\/api\/trainer\/clients\/([\w-]+)\/photos$/)) && m === 'GET') {
    if (!assigned(me.id, mm[1])) return send(res, 403, { error: 'Este usuario no está asignado a ti' });
    if (!shareOf(blob(mm[1])).fotos) return send(res, 403, { error: 'El usuario no comparte sus fotos' });
    return send(res, 200, { photos: qa('SELECT id,date,pose,data FROM photos WHERE user_id=? ORDER BY date DESC', mm[1]) });
  }

  // Admin
  if (p.startsWith('/api/admin/') && !admin) return send(res, 403, { error: 'Solo para el administrador' });
  if (p === '/api/admin/invites' && m === 'GET') { const o = {}; qa('SELECT role,code FROM invites').forEach(r => o[r.role] = r.code); return send(res, 200, o); }
  if ((mm = p.match(/^\/api\/admin\/invites\/(user|trainer)$/)) && m === 'POST') { run('UPDATE invites SET code=? WHERE role=?', rid(9), mm[1]); const o = {}; qa('SELECT role,code FROM invites').forEach(r => o[r.role] = r.code); return send(res, 200, o); }
  if ((mm = p.match(/^\/api\/admin\/users\/([\w-]+)$/)) && m === 'PUT') { const b = await body(req); if (mm[1] === me.id) return send(res, 400, { error: 'No puedes cambiar tu propio rol' }); if (!['user', 'trainer'].includes(b.role)) return send(res, 400, { error: 'Rol no válido' }); run('UPDATE users SET role=? WHERE id=?', b.role, mm[1]); if (b.role === 'user') run('DELETE FROM assignments WHERE trainer_id=?', mm[1]); return send(res, 200, { ok: 1 }); }
  if ((mm = p.match(/^\/api\/admin\/users\/([\w-]+)$/)) && m === 'DELETE') { if (mm[1] === me.id) return send(res, 400, { error: 'No puedes borrarte a ti mismo' }); for (const t of ['sessions', 'data']) run(`DELETE FROM ${t} WHERE user_id=?`, mm[1]); run('DELETE FROM assignments WHERE trainer_id=? OR user_id=?', mm[1], mm[1]); run('DELETE FROM events WHERE from_id=? OR to_id=?', mm[1], mm[1]); run('DELETE FROM photos WHERE user_id=?', mm[1]); run('DELETE FROM follows WHERE follower=? OR followee=?', mm[1], mm[1]); run('DELETE FROM users WHERE id=?', mm[1]); return send(res, 200, { ok: 1 }); }
  return send(res, 404, { error: 'No encontrado' });
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon' };
function stat(req, res, p) {
  let f = path.normalize(path.join(PUB, decodeURIComponent(p)));
  if (f !== PUB && !f.startsWith(PUB + path.sep)) { res.writeHead(403); return res.end(); }
  if (p === '/' || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(PUB, 'index.html');
  const ext = path.extname(f);
  res.writeHead(200, Object.assign({ 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Cache-Control': /\.(png|svg|jpg)$/.test(ext) ? 'public, max-age=86400' : 'no-cache' }, SEC, ext === '.html' ? { 'Content-Security-Policy': CSP } : {}));
  fs.createReadStream(f).pipe(res);
}

http.createServer(async (req, res) => {
  const p = new URL(req.url, 'http://x').pathname;
  try { if (p.startsWith('/api/')) await api(req, res, p); else stat(req, res, p); }
  catch (e) { console.error(e); if (!res.headersSent) send(res, e.message === 'big' ? 413 : 400, { error: e.message === 'big' ? 'Datos demasiado grandes' : 'Petición no válida' }); }
}).listen(PORT, () => console.log('Entreno en el puerto ' + PORT));
