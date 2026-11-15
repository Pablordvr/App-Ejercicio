/* Seguimiento entrenador–cliente (avisos, "me molesta", comentarios, cuestionarios, privacidad, estado antes de entrenar)
   y comunidad entre amigos (feed, seguir, "me gusta" y ranking semanal por puntos). */
(() => {
'use strict';
const A = window.App, X = A.EXT, { esc, $, on } = A;
const db = () => A.db, me = () => (A.API.user || {}).id;

/* ---------- Avisos (eventos del servidor) ---------- */
const EV = { list: [], names: {}, t: 0 };
const KIND = { comment: ['Comentario', 'pencil'], alert: ['Molestia', 'bulb'], checkin_req: ['Cuestionario', 'clipboard'], checkin: ['Respuesta al cuestionario', 'check'], note: ['Mensaje', 'pencil'], like: ['Me gusta', 'trophy'] };
const nm = id => id === me() ? 'Tú' : (EV.names[id] || 'Alguien');
async function loadEv(force) {
  if (!A.API.user || (!force && Date.now() - EV.t < 20000)) return;
  try { const r = await A.api('/events'); EV.list = r.events; EV.names = r.names; EV.t = Date.now(); badge(); } catch (e) {}
}
const unread = () => EV.list.filter(e => e.to_id === me() && !e.read);
function badge() {
  let b = $('#bell');
  if (!b) { const h = $('header'); if (!h) return; b = document.createElement('a'); b.id = 'bell'; b.className = 'ib'; b.href = '#/avisos'; b.title = 'Avisos'; b.style.cssText = 'text-decoration:none;position:relative'; h.insertBefore(b, $('#hact')); }
  const n = unread().length; b.innerHTML = '<i class="ic ic-bell"></i>' + (n ? `<span class="badge" style="position:absolute;top:-2px;right:-4px">${n}</span>` : '');
  b.style.display = A.API.user ? '' : 'none';
}
const send = (to, kind, body = {}, ref = '') => A.api('/events', { method: 'POST', body: { to, kind, ref, body } }).then(r => { loadEv(true); return r; });
const visible = () => document.visibilityState === 'visible';
X.onBoot.push(() => { setInterval(() => { if (visible()) loadEv(); }, 60000); document.addEventListener('visibilitychange', () => { if (visible()) loadEv(true); }); });
X.onLogin.push(() => loadEv(true));
X.onLogout.push(() => { EV.list = []; EV.names = {}; EV.t = 0; badge(); }); // que la siguiente cuenta en este dispositivo no vea avisos ajenos
function evText(e) {
  const b = e.body || {};
  if (e.kind === 'comment' || e.kind === 'note') return esc(b.text || '');
  if (e.kind === 'alert') return `<b>${esc(b.ex || '')}</b> · intensidad ${esc(b.lvl)}/5${b.txt ? ' · ' + esc(b.txt) : ''}`;
  if (e.kind === 'checkin_req') return e.from_id === me() ? 'Cuestionario de seguimiento enviado' : 'Te pide que respondas un cuestionario de seguimiento';
  if (e.kind === 'checkin') return Object.entries(b.a || {}).map(([k, v]) => `${esc(Object.prototype.hasOwnProperty.call(Q, k) ? Q[k][0] : k)}: <b>${esc(v)}</b>`).join(' · ');
  if (e.kind === 'like') return `Le gusta tu entreno ${esc(b.title || '')}`;
  return '';
}
const evRow = e => `<div class="it" style="align-items:flex-start"><i class="ic ic-${(KIND[e.kind] || ['', 'bulb'])[1]}" style="margin-top:3px"></i><div class="sp"><div class="sm"><b>${esc(nm(e.from_id))}</b>${e.from_id === me() ? ' → ' + esc(nm(e.to_id)) : ''} <span class="mut">· ${esc((KIND[e.kind] || [e.kind])[0])}${e.body && e.body.title && e.kind === 'comment' ? ' en “' + esc(e.body.title) + '”' : ''}</span></div>
  <div class="sm">${evText(e)}</div><div class="xs mut">${A.fdt(e.created)}</div>
  ${e.kind === 'checkin_req' && e.to_id === me() && !answered(e) ? `<button class="btn-s btn-p" data-a="ckAnswer" data-id="${e.id}" data-to="${esc(e.from_id)}" style="margin-top:6px">Responder</button>` : ''}
  ${(e.kind === 'comment' || e.kind === 'note' || e.kind === 'alert') && e.to_id === me() ? `<button class="btn-s" data-a="evReply" data-to="${esc(e.from_id)}" data-ref="${esc(e.ref || '')}" data-t="${esc((e.body || {}).title || '')}" style="margin-top:6px">Responder</button>` : ''}</div></div>`;
X.nav.avisos = 'inicio';
X.routes.avisos = async () => {
  A.setHeader('Avisos', true); A.view.innerHTML = '<div class="empty">Cargando…</div>';
  await loadEv(true);
  const ids = unread().map(e => e.id);
  const L = EV.list.filter(e => e.kind !== 'like' || e.to_id === me()).slice(0, 100);
  A.view.innerHTML = `<div class="card list">${L.map(evRow).join('') || '<div class="empty">No tienes avisos</div>'}</div>`;
  if (ids.length) { try { await A.api('/events/read', { method: 'POST', body: { ids } }); EV.list.forEach(e => { if (ids.includes(e.id)) e.read = 1; }); badge(); } catch (e) {} }
};
X.actions.evReply = async d => { const t = ((await A.askText('Tu respuesta')) || '').trim(); if (!t) return; try { await send(d.to, d.ref ? 'comment' : 'note', { text: t, title: d.t }, d.ref); A.toast('Enviado'); A.route(); } catch (e) { A.toast(e.message); } };

/* ---------- Cuestionario de seguimiento ---------- */
const Q = { sueno: ['Sueño', 5], energia: ['Energía', 5], estres: ['Estrés', 5], dieta: ['Cumplimiento de la dieta', 5], dolor: ['Molestias', 5], peso: ['Peso (opcional)', 0], nota: ['Comentario', 0] };
const answered = req => EV.list.some(e => e.kind === 'checkin' && e.ref === 'c:' + req.id);
on('inicioTop', () => {
  const P = EV.list.filter(e => e.kind === 'checkin_req' && e.to_id === me() && !answered(e));
  const N = unread().filter(e => e.kind !== 'checkin_req');
  return (P.length ? `<div class="card hl"><div class="row"><div class="sp"><div class="b">${esc(nm(P[0].from_id))} te ha enviado un cuestionario</div><div class="xs mut">2 minutos: sueño, energía, molestias…</div></div><button class="btn btn-p btn-s" data-a="ckAnswer" data-id="${P[0].id}" data-to="${esc(P[0].from_id)}">Responder</button></div></div>` : '')
    + (N.length ? `<a class="card row" href="#/avisos" style="padding:12px 18px"><span class="pic c-lime" style="width:34px;height:34px;border-radius:10px;display:grid;place-items:center"><i class="ic ic-bell"></i></span><div class="sp b sm">${N.length} aviso${N.length > 1 ? 's' : ''} nuevo${N.length > 1 ? 's' : ''}</div><span class="mut">›</span></a>` : '');
});
X.actions.ckAnswer = d => {
  const ans = {};
  const m = A.modal(`<h2>Cuestionario de seguimiento</h2>${Object.entries(Q).map(([k, [l, n]]) => n ? `<div class="sm" style="margin-top:8px">${l} <span class="xs mut">(1 = ${k === 'estres' || k === 'dolor' ? 'nada' : 'muy mal'}, 5 = ${k === 'estres' || k === 'dolor' ? 'mucho' : 'muy bien'})</span></div><div>${[1, 2, 3, 4, 5].map(v => `<span class="chip" data-q="${k}" data-v="${v}">${v}</span>`).join('')}</div>`
    : `<label class="sm" style="display:block;margin-top:8px">${l}<input data-qt="${k}" ${k === 'peso' ? 'inputmode="decimal"' : ''} style="margin-top:4px"></label>`).join('')}
    <div class="row" style="margin-top:14px"><button class="btn sp" data-x="c">Cancelar</button><button class="btn btn-p sp" data-x="s">Enviar</button></div>`);
  m.addEventListener('click', async e => {
    const c = e.target.closest('[data-q]'); if (c) { ans[c.dataset.q] = c.dataset.v; m.querySelectorAll(`[data-q="${c.dataset.q}"]`).forEach(x => x.classList.toggle('on', x === c)); return; }
    const x = e.target.closest('[data-x]'); if (!x) return; if (x.dataset.x === 'c') return A.closeModal();
    m.querySelectorAll('[data-qt]').forEach(i => { if (i.value.trim()) ans[i.dataset.qt] = i.value.trim().slice(0, 300); });
    if (Object.keys(ans).length < 3) return A.toast('Responde al menos las preguntas de 1 a 5');
    if (ans.peso) { const v = A.fromU(ans.peso); if (v > 20) { db().measures.push({ id: A.uid(), type: 'Peso corporal', value: v, date: Date.now() }); A.save(); } }
    try { await send(d.to, 'checkin', { a: ans }, 'c:' + d.id); A.closeModal(); A.toast('Respuestas enviadas'); A.route(); } catch (err) { A.toast(err.message); }
  });
};

/* ---------- Estado antes de entrenar y "me molesta" ---------- */
on('activeTop', () => {
  const a = A.active; let h = '';
  if (a.notes) h += `<div class="cue"><i class="ic ic-bulb"></i><span>${esc(a.notes).replace(/\n/g, '<br>')}</span></div>`;
  const md = a.mood || {};
  if (!(md.sleep && md.energy)) h += `<div class="card"><div class="sm b">¿Cómo llegas hoy?</div>${[['sleep', 'Sueño'], ['energy', 'Energía']].map(([k, l]) => `<div class="row sm" style="margin-top:6px"><span style="width:70px">${l}</span>${[1, 2, 3, 4, 5].map(v => `<span class="chip ${md[k] === v ? 'on' : ''}" data-a="mood" data-k="${k}" data-v="${v}">${v}</span>`).join('')}</div>`).join('')}<div class="xs mut" style="margin-top:4px">1 = muy mal · 5 = genial. Tu entrenador lo verá junto al entreno.</div></div>`;
  return h;
});
X.actions.mood = d => { const D = db(), k = new Date().toISOString().slice(0, 10), m = D.settings.mood && D.settings.mood.d === k ? D.settings.mood : { d: k }; m[d.k] = +d.v; D.settings.mood = m; A.save();
  const a = A.active; if (a) { a.mood = Object.assign({}, a.mood, { [d.k]: +d.v }); A.saveActive(); } A.route(); };
on('exMenu', () => '<div class="it" data-x="pain" style="color:var(--warn)"><i class="ic ic-bulb"></i> Me molesta</div>');
X.exMenu.pain = ei => {
  const it = A.active.items[ei], name = A.exName(it.exId); let lvl = 0;
  const m = A.modal(`<h2>Me molesta: ${esc(name)}</h2><div class="sm">Intensidad</div><div>${[1, 2, 3, 4, 5].map(v => `<span class="chip" data-l="${v}">${v}</span>`).join('')}</div>
    <label class="sm" style="display:block;margin-top:8px">¿Dónde y cómo?<input id="pt" placeholder="Ej. hombro derecho al bajar"></label>
    <div class="xs mut" style="margin-top:6px">${(A.API.trainers || []).length ? 'Se avisará a tu entrenador al momento.' : 'Se guardará en el entreno.'} Si es un dolor fuerte, para y consulta a un profesional.</div>
    <div class="row" style="margin-top:12px"><button class="btn sp" data-x="c">Cancelar</button><button class="btn btn-p sp" data-x="alt">Enviar y ver alternativas</button></div><button class="btn btn-w" data-x="s" style="margin-top:8px">Solo enviar</button>`);
  m.addEventListener('click', async e => {
    const c = e.target.closest('[data-l]'); if (c) { lvl = +c.dataset.l; m.querySelectorAll('[data-l]').forEach(x => x.classList.toggle('on', x === c)); return; }
    const x = e.target.closest('[data-x]'); if (!x) return; if (x.dataset.x === 'c') return A.closeModal();
    if (!lvl) return A.toast('Elige la intensidad');
    const txt = $('#pt', m).value.trim().slice(0, 300);
    it.pain = { lvl, txt }; it.note = (it.note ? it.note + ' · ' : '') + `Molestia ${lvl}/5${txt ? ': ' + txt : ''}`; A.saveActive(); A.closeModal();
    const T = A.API.trainers || [];
    for (const t of T) { try { await send(t.id, 'alert', { ex: name, lvl, txt }, 'w:' + A.active.id); } catch (err) {} }
    A.toast(T.length ? 'Aviso enviado a tu entrenador' : 'Anotado en el entreno');
    if (x.dataset.x === 'alt' && X.exMenu.alt) X.exMenu.alt(ei); else A.renderActive();
  });
};

/* ---------- Comentarios en entrenos y técnica ---------- */
const thread = ref => EV.list.filter(e => e.ref === ref && (e.kind === 'comment' || e.kind === 'alert')).sort((a, b) => a.created - b.created);
const threadHtml = ref => thread(ref).map(e => `<div class="sm" style="margin-top:6px;padding:6px 8px;border-radius:8px;background:var(--card2)"><b>${esc(nm(e.from_id))}</b>${e.kind === 'alert' ? ' <span class="xs" style="color:var(--warn)">molestia</span>' : ''}: ${evText(e)} <span class="xs mut">${A.fdt(e.created)}</span></div>`).join('');
on('clienteW', (w, u) => `${w.mood ? `<div class="xs mut">Antes de entrenar: sueño ${esc(w.mood.sleep)}/5 · energía ${esc(w.mood.energy)}/5</div>` : ''}${w.items.some(i => i.pain) ? `<div class="xs" style="color:var(--warn)">Molestias: ${w.items.filter(i => i.pain).map(i => esc(i.pain.lvl) + '/5 ' + esc(i.pain.txt || '')).join(' · ')}</div>` : ''}${threadHtml('w:' + w.id)}<button class="btn-s" data-a="cmt" data-u="${esc(u.id)}" data-ref="w:${esc(w.id)}" data-t="${esc(w.name)}" style="margin-top:6px"><i class="ic ic-pencil"></i> Comentar</button>`);
on('clienteA', (a, u) => `${threadHtml('a:' + a.id)}<button class="btn-s" data-a="cmt" data-u="${esc(u.id)}" data-ref="a:${esc(a.id)}" data-t="técnica" style="margin-top:6px"><i class="ic ic-pencil"></i> Comentar la técnica</button>`);
X.actions.cmt = async d => { const t = ((await A.askText('Comentario para el usuario')) || '').trim(); if (!t) return; try { await send(d.u, 'comment', { text: t.slice(0, 2000), title: d.t }, d.ref); A.toast('Comentario enviado'); A.route(); } catch (e) { A.toast(e.message); } };
on('workout', w => { const T = thread('w:' + w.id); return T.length ? `<div class="card"><h3>Comentarios</h3>${threadHtml('w:' + w.id)}${T.some(e => e.from_id !== me()) ? `<button class="btn-s" data-a="evReply" data-to="${esc(T.find(e => e.from_id !== me()).from_id)}" data-ref="w:${esc(w.id)}" data-t="${esc(w.name)}" style="margin-top:8px">Responder</button>` : ''}</div>` : ''; });

/* ---------- Vista del entrenador: pestañas Seguimiento y Fotos ---------- */
on('trainerTop', () => {
  const L = unread().filter(e => ['alert', 'checkin', 'comment', 'note'].includes(e.kind)).slice(0, 6);
  return L.length ? `<div class="card"><div class="row"><h3 class="sp" style="margin:0">Avisos de tus usuarios</h3><a class="sm" href="#/avisos">Ver todos</a></div><div class="list">${L.map(evRow).join('')}</div></div>` : '';
});
on('clienteTab', (tab, u, d, hidden) => {
  if (tab === 'fotos') {
    if (hidden.includes('fotos')) return '<div class="card"><div class="empty">El usuario ha decidido no compartir sus fotos contigo.</div></div>';
    setTimeout(async () => { const el = $('#cfotos'); if (!el) return; try { const r = await A.api('/trainer/clients/' + u.id + '/photos'); el.innerHTML = A.Progreso.photosHtml(r.photos, false); } catch (e) { el.innerHTML = `<div class="empty">${esc(e.message)}</div>`; } }, 0);
    return '<div id="cfotos"><div class="empty">Cargando…</div></div>';
  }
  const L = EV.list.filter(e => (e.from_id === u.id || e.to_id === u.id) && e.kind !== 'like');
  const cks = L.filter(e => e.kind === 'checkin'), al = L.filter(e => e.kind === 'alert'), msgs = L.filter(e => e.kind === 'comment' || e.kind === 'note');
  const lastReq = L.find(e => e.kind === 'checkin_req');
  return `<div class="card"><div class="row"><h3 class="sp" style="margin:0">Seguimiento</h3><button class="btn-s btn-p" data-a="ckSend" data-u="${esc(u.id)}">Enviar cuestionario</button><button class="btn-s" data-a="msgU" data-u="${esc(u.id)}">Mensaje</button></div>
    ${lastReq && !answered(lastReq) ? `<div class="xs mut" style="margin-top:6px">Cuestionario enviado el ${A.fdate(lastReq.created)}, pendiente de respuesta.</div>` : ''}</div>
    <div class="card"><h3>Respuestas a cuestionarios</h3><div class="list">${cks.map(evRow).join('') || '<div class="empty sm">Sin respuestas todavía</div>'}</div></div>
    <div class="card"><h3>Molestias avisadas</h3><div class="list">${al.map(evRow).join('') || '<div class="empty sm">Ninguna</div>'}</div></div>
    <div class="card"><h3>Mensajes y comentarios</h3><div class="list">${msgs.map(evRow).join('') || '<div class="empty sm">Ninguno</div>'}</div></div>`;
});
X.actions.ckSend = async d => { if (!await A.ask('¿Enviar el cuestionario de seguimiento (sueño, energía, estrés, dieta, molestias, peso y comentario)?', 'Enviar')) return; try { await send(d.u, 'checkin_req', {}); A.toast('Cuestionario enviado'); A.route(); } catch (e) { A.toast(e.message); } };
X.actions.msgU = async d => { const t = ((await A.askText('Mensaje para el usuario')) || '').trim(); if (!t) return; try { await send(d.u, 'note', { text: t.slice(0, 2000) }); A.toast('Mensaje enviado'); A.route(); } catch (e) { A.toast(e.message); } };
// recarga los avisos al entrar en pantallas que los muestran y repinta si han cambiado
window.addEventListener('hashchange', async () => {
  const h = location.hash || ''; if (!/^#\/(cliente|entrenadores|workout|inicio)/.test(h)) return;
  const sig = () => EV.list.map(e => e.id + ':' + e.read).join(','), before = sig();
  await loadEv(true); if (sig() !== before && location.hash === h) A.route();
});

/* ---------- Privacidad y comunidad en Ajustes ---------- */
const share = () => Object.assign({ hist: true, meas: true, tec: true, fotos: true }, db().settings.share || {});
on('settings', () => {
  const s = share(), hasT = (A.API.trainers || []).length;
  return `<div class="card"><h3>Privacidad</h3>${hasT ? `<div class="sm mut" style="margin-bottom:6px">Qué ve tu entrenador:</div>${[['hist', 'Historial de entrenos y sus rutinas'], ['meas', 'Medidas corporales'], ['tec', 'Análisis de técnica'], ['fotos', 'Fotos de progreso']].map(([k, l]) => `<label class="row sm" style="margin:6px 0;cursor:pointer"><span class="sp">${l}</span><input type="checkbox" data-share="${k}" ${s[k] ? 'checked' : ''} style="width:auto"></label>`).join('')}` : '<div class="sm mut">No tienes entrenador asignado.</div>'}
    <label class="row sm" style="margin:10px 0 0;cursor:pointer"><span class="sp">Compartir mis entrenos con mis amigos (Comunidad)</span><input type="checkbox" data-share="public" ${db().settings.public ? 'checked' : ''} style="width:auto"></label>
    <div class="xs mut" style="margin-top:6px">Tus amigos solo ven el nombre del entreno, la fecha, la duración, el volumen, los récords y los puntos. Nunca tus medidas ni tus fotos.</div></div>`;
});
document.addEventListener('change', e => {
  const el = e.target, k = el.dataset.share; if (!k) return;
  if (k === 'public') db().settings.public = el.checked; else db().settings.share = Object.assign(share(), { [k]: el.checked });
  A.save(); A.toast('Guardado');
});

/* ---------- Comunidad ---------- */
let comTab = 'feed';
X.nav.amigos = 'inicio';
on('inicioSide', () => '<a class="card row" href="#/amigos" style="text-decoration:none;color:inherit"><i class="ic ic-users"></i><div class="sp b">Amigos y ranking</div><span class="mut">›</span></a>');
X.routes.amigos = async () => {
  A.setHeader('Comunidad', true); A.view.innerHTML = '<div class="empty">Cargando…</div>';
  let r; try { r = await A.api('/community?ws=' + A.weekStart(Date.now())); } catch (e) { A.view.innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
  if (!(location.hash || '').startsWith('#/amigos')) return;
  let h = `<div style="margin-bottom:10px">${[['feed', 'Actividad'], ['rank', 'Ranking semanal'], ['gente', 'Personas']].map(([k, l]) => `<span class="chip ${comTab === k ? 'on' : ''}" data-a="comTab" data-v="${k}">${l}</span>`).join('')}</div>`;
  if (!db().settings.public) h += `<div class="card sm">Tu actividad no se comparte. <button class="btn-s btn-p" data-a="goPublic">Compartir mis entrenos</button><div class="xs mut" style="margin-top:4px">Solo nombre del entreno, fecha, duración, volumen, récords y puntos.</div></div>`;
  if (comTab === 'feed') h += r.feed.length ? r.feed.map(f => `<div class="card"><div class="row"><div class="av">${esc((f.name || '?')[0])}</div><div class="sp"><div class="b">${esc(f.name)}</div><div class="xs mut">${A.fdt(f.w.start)}</div></div>${f.uid !== me() ? `<button class="btn-s ${f.liked ? 'btn-p' : ''}" data-a="like" data-u="${esc(f.uid)}" data-id="${esc(f.w.id)}" data-t="${esc(f.w.name)}" ${f.liked ? 'disabled' : ''}><i class="ic ic-trophy"></i> ${f.likes || ''}</button>` : `<span class="xs mut">${f.likes ? f.likes + ' me gusta' : ''}</span>`}</div>
      <h3 style="margin:8px 0 4px">${esc(f.w.name)}</h3><div class="stats"><div><span>Duración</span><b>${A.dur(f.w.end - f.w.start)}</b></div><div><span>Volumen</span><b>${A.fW(f.w.volume || 0)}</b></div><div><span>Puntos</span><b>${f.w.points || 0}</b></div>${f.w.records ? `<div><span>Récords</span><b>${f.w.records}</b></div>` : ''}</div>
      <div class="xs mut">${(f.w.ex || []).map(esc).join(', ')}</div></div>`).join('') : '<div class="card"><div class="empty">Sigue a tus amigos en “Personas” para ver aquí sus entrenos.</div></div>';
  if (comTab === 'rank') h += `<div class="card"><h3>Esta semana</h3><div class="xs mut" style="margin-bottom:6px">Tú y las personas que sigues. Puntos: 10 por entreno, 1 por serie, 5 por superar tu volumen anterior y 10 por récord.</div><div class="list">${r.rank.map((x, i) => `<div class="it"><b style="width:26px">${i + 1}</b><div class="sp ${x.uid === me() ? 'b' : ''}">${esc(x.name)}${x.uid === me() ? ' (tú)' : ''}</div><span class="xs mut" style="margin-right:10px">${x.n} entrenos</span><b>${x.pts}</b></div>`).join('') || '<div class="empty sm">Sin datos esta semana</div>'}</div></div>`;
  if (comTab === 'gente') h += `<div class="card list">${r.users.map(u => `<div class="it"><div class="av">${esc((u.name || '?')[0])}</div><div class="sp"><div class="b">${esc(u.name)}</div><div class="xs mut">${u.public ? 'Comparte sus entrenos' : 'No comparte sus entrenos'}</div></div>${u.following ? `<button class="btn-s" data-a="follow" data-u="${esc(u.id)}" data-v="0">Dejar de seguir</button>` : `<button class="btn-s btn-p" data-a="follow" data-u="${esc(u.id)}" data-v="1" ${u.public ? '' : 'disabled'}>Seguir</button>`}</div>`).join('') || '<div class="empty">Aún no hay más personas en la app</div>'}</div>`;
  A.view.innerHTML = h;
};
X.actions.comTab = d => { comTab = d.v; A.route(); };
X.actions.goPublic = () => { db().settings.public = true; A.save(); A.pushData().then(() => A.route()); };
X.actions.follow = async d => { try { await A.api('/follow/' + d.u, { method: d.v === '1' ? 'POST' : 'DELETE' }); A.route(); } catch (e) { A.toast(e.message); } };
X.actions.like = async (d, el) => { try { el.disabled = true; await send(d.u, 'like', { title: d.t }, 'w:' + d.id); A.route(); } catch (e) { el.disabled = false; A.toast(e.message); } };

A.Seguimiento = { loadEv, EV, send };
})();
