/* Carrera y bici por GPS: grabación con mapa en vivo, ritmo por kilómetro, desnivel,
   récords, totales, entrada manual e importación/exportación de GPX.
   Límite del iPhone: una app web solo recibe el GPS con la pantalla encendida, así que
   mientras se graba se mantiene despierta (Wake Lock) y se avisa si hay un corte. */
(() => {
'use strict';
const A = window.App, X = A.EXT, { esc, $, on } = A;
const db = () => A.db, DAY = A.DAY;

/* ---------- Deportes ---------- */
const SPORTS = {
  run:  { label: 'Carrera', ic: 'run', color: '#D7FF3A', pace: 1, met: 9.8, cls: 'c-lime' },
  trail:{ label: 'Trail', ic: 'mountain', color: '#3AFFBE', pace: 1, met: 10.5, cls: 'c-mint' },
  bike: { label: 'Bici', ic: 'bike', color: '#4fc3f7', pace: 0, met: 7.5, cls: 'c-sky' },
  walk: { label: 'Caminar', ic: 'walk', color: '#ffc400', pace: 1, met: 3.8, cls: 'c-gold' }
};
const SP = s => SPORTS[s] || SPORTS.run;
const sportList = () => Object.keys(SPORTS);

/* ---------- Medidas y formato ---------- */
const RAD = Math.PI / 180;
// Distancia entre dos puntos en metros (Haversine)
function hav(a, b) {
  const dla = (b.lat - a.lat) * RAD, dlo = (b.lon - a.lon) * RAD;
  const s = Math.sin(dla / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dlo / 2) ** 2;
  return 6371008.8 * 2 * Math.asin(Math.min(1, Math.sqrt(s)));
}
const km = m => { const v = m / 1000, d = v >= 100 ? 1 : 2; return v.toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d }); };
const fkm = m => km(m) + ' km';
// Ritmo en min/km a partir de metros y milisegundos
function pace(m, ms) {
  if (!m || !ms) return '–';
  const s = ms / 1000 / (m / 1000);
  if (!isFinite(s) || s > 5999) return '–';
  return Math.floor(s / 60) + ':' + String(Math.round(s % 60)).padStart(2, '0');
}
const kmh = (m, ms) => !m || !ms ? '–' : A.fmtN(m / 1000 / (ms / 3600000));
// Dato principal según el deporte: ritmo para correr, velocidad para la bici
const speedTxt = (sport, m, ms) => SP(sport).pace ? pace(m, ms) + ' /km' : kmh(m, ms) + ' km/h';
const speedLabel = sport => SP(sport).pace ? 'Ritmo' : 'Velocidad';

/* ---------- Polilínea codificada (formato de Google, 5 decimales) ---------- */
function encPoly(pts) {
  let out = '', la = 0, lo = 0;
  const chunk = v => { v = v < 0 ? ~(v << 1) : v << 1; let s = ''; while (v >= 0x20) { s += String.fromCharCode((0x20 | (v & 0x1f)) + 63); v >>= 5; } return s + String.fromCharCode(v + 63); };
  for (const p of pts) {
    const y = Math.round(p.lat * 1e5), x = Math.round(p.lon * 1e5);
    out += chunk(y - la) + chunk(x - lo); la = y; lo = x;
  }
  return out;
}
function decPoly(s) {
  const pts = []; let i = 0, la = 0, lo = 0;
  while (i < s.length) {
    let r = 0, sh = 0, b;
    do { b = s.charCodeAt(i++) - 63; r |= (b & 0x1f) << sh; sh += 5; } while (b >= 0x20 && i < s.length);
    la += (r & 1) ? ~(r >> 1) : (r >> 1);
    r = 0; sh = 0;
    do { b = s.charCodeAt(i++) - 63; r |= (b & 0x1f) << sh; sh += 5; } while (b >= 0x20 && i < s.length);
    lo += (r & 1) ? ~(r >> 1) : (r >> 1);
    pts.push({ lat: la / 1e5, lon: lo / 1e5 });
  }
  return pts;
}
// Quita puntos que no cambian la forma del recorrido (Douglas-Peucker sobre grados)
function simplify(pts, tol) {
  if (pts.length < 3) return pts.slice();
  const sq = (a, b) => (a.lat - b.lat) ** 2 + (a.lon - b.lon) ** 2;
  const segDist = (p, a, b) => {
    let x = a.lat, y = a.lon, dx = b.lat - x, dy = b.lon - y;
    if (dx || dy) { const t = ((p.lat - x) * dx + (p.lon - y) * dy) / (dx * dx + dy * dy); if (t > 1) { x = b.lat; y = b.lon; } else if (t > 0) { x += dx * t; y += dy * t; } }
    return (p.lat - x) ** 2 + (p.lon - y) ** 2;
  };
  const keep = new Array(pts.length).fill(false); keep[0] = keep[pts.length - 1] = true;
  const stack = [[0, pts.length - 1]], t2 = tol * tol;
  while (stack.length) {
    const [i0, i1] = stack.pop(); let max = 0, idx = -1;
    for (let i = i0 + 1; i < i1; i++) { const d = segDist(pts[i], pts[i0], pts[i1]); if (d > max) { max = d; idx = i; } }
    if (max > t2 && idx > 0) { keep[idx] = true; stack.push([i0, idx], [idx, i1]); }
  }
  void sq;
  return pts.filter((p, i) => keep[i]);
}

/* ---------- Mapa (lienzo propio con teselas, sin librerías) ---------- */
const TILE = 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'; // © OpenStreetMap, © CARTO
const prjX = (lon, n) => (lon + 180) / 360 * n;
const prjY = (lat, n) => { const r = lat * RAD; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n; };
const tiles = new Map(); // caché de teselas en memoria
let tileOk = null, tileBad = 0;   // null = aún no se sabe si el servidor de mapas responde

function makeMap(box, opt = {}) {
  const cv = document.createElement('canvas'); cv.className = 'cmapc'; box.appendChild(cv);
  const ctx = cv.getContext('2d');
  const dpr = Math.min(2, window.devicePixelRatio || 1), rr = dpr > 1 ? '@2x' : '';
  let pts = [], z = 15, cx = 0, cy = 0, live = null, dead = false, pend = false;
  const size = () => { const r = box.getBoundingClientRect(); cv.width = Math.max(1, Math.round(r.width * dpr)); cv.height = Math.max(1, Math.round(r.height * dpr)); cv.style.width = r.width + 'px'; cv.style.height = r.height + 'px'; return { w: r.width, h: r.height }; };

  function tile(z, x, y) {
    const n = 1 << z; if (y < 0 || y >= n) return null;
    x = ((x % n) + n) % n;
    const k = z + '/' + x + '/' + y; let im = tiles.get(k);
    if (im === undefined) {
      im = new Image();
      im.onload = () => { tileOk = true; draw(); };
      im.onerror = () => { tiles.set(k, null); if (tileOk === null && ++tileBad >= 4) { tileOk = false; draw(); } };
      im.src = TILE.replace('{s}', 'abcd'[(x + y) % 4]).replace('{z}', z).replace('{x}', x).replace('{y}', y).replace('{r}', rr);
      tiles.set(k, im);
      if (tiles.size > 400) for (const kk of [...tiles.keys()].slice(0, 100)) tiles.delete(kk);
    }
    return im && im.complete && im.naturalWidth ? im : null;
  }

  function draw() {
    if (dead) return;
    if (pend) return; pend = true;
    requestAnimationFrame(() => {
      pend = false; if (dead) return;
      const { w, h } = size(), n = 256 * (1 << z);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#101014'; ctx.fillRect(0, 0, w, h);
      // teselas que caen dentro de la vista
      const x0 = cx - w / 2, y0 = cy - h / 2;
      const tx0 = Math.floor(x0 / 256), ty0 = Math.floor(y0 / 256);
      for (let tx = tx0; tx * 256 < x0 + w; tx++) for (let ty = ty0; ty * 256 < y0 + h; ty++) {
        const im = tile(z, tx, ty); if (im) ctx.drawImage(im, tx * 256 - x0, ty * 256 - y0, 256, 256);
      }
      // recorrido
      if (pts.length > 1) {
        const P = pts.map(p => ({ x: prjX(p.lon, n) - x0, y: prjY(p.lat, n) - y0 }));
        ctx.lineJoin = ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = 8;
        ctx.beginPath(); P.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke();
        ctx.strokeStyle = opt.color || '#D7FF3A'; ctx.lineWidth = 4;
        ctx.beginPath(); P.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke();
        const dot = (p, fill) => { ctx.beginPath(); ctx.arc(p.x, p.y, 6, 0, 7); ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = '#000'; ctx.stroke(); };
        dot(P[0], '#fff'); dot(P[P.length - 1], opt.color || '#D7FF3A');
      }
      if (live) { const p = { x: prjX(live.lon, n) - x0, y: prjY(live.lat, n) - y0 };
        ctx.beginPath(); ctx.arc(p.x, p.y, 13, 0, 7); ctx.fillStyle = 'rgba(215,255,58,.25)'; ctx.fill();
        ctx.beginPath(); ctx.arc(p.x, p.y, 6, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); }
      ctx.font = '10px -apple-system, sans-serif'; ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.textAlign = 'right';
      ctx.fillText(tileOk === false ? 'Sin mapa de calles · solo el recorrido' : '© OpenStreetMap · CARTO', w - 6, h - 6);
    });
  }

  function fit(L) {
    pts = L || [];
    const { w, h } = size();
    if (!pts.length) { draw(); return; }
    let la0 = 90, la1 = -90, lo0 = 180, lo1 = -180;
    for (const p of pts) { la0 = Math.min(la0, p.lat); la1 = Math.max(la1, p.lat); lo0 = Math.min(lo0, p.lon); lo1 = Math.max(lo1, p.lon); }
    z = 17;
    while (z > 2) {
      const n = 256 * (1 << z);
      if ((prjX(lo1, n) - prjX(lo0, n)) < w - 40 && (prjY(la0, n) - prjY(la1, n)) < h - 40) break;
      z--;
    }
    const n = 256 * (1 << z);
    cx = (prjX(lo0, n) + prjX(lo1, n)) / 2; cy = (prjY(la0, n) + prjY(la1, n)) / 2;
    draw();
  }
  function center(p, zoom) { const n = 256 * (1 << (z = zoom || z)); cx = prjX(p.lon, n); cy = prjY(p.lat, n); }

  // gestos: arrastrar y pellizcar
  if (!opt.still) {
    let drag = null, pinch = null;
    const at = e => { const t = e.touches; return t ? { x: t[0].clientX, y: t[0].clientY } : { x: e.clientX, y: e.clientY }; };
    const down = e => { if (e.touches && e.touches.length === 2) { pinch = { d: Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY), z }; drag = null; return; } drag = at(e); opt.onMove && opt.onMove(); };
    const move = e => {
      if (pinch && e.touches && e.touches.length === 2) { e.preventDefault();
        const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
        const nz = Math.max(3, Math.min(18, Math.round(pinch.z + Math.log2(d / pinch.d))));
        if (nz !== z) { const f = 2 ** (nz - z); cx *= f; cy *= f; z = nz; draw(); } return; }
      if (!drag) return; e.preventDefault();
      const p = at(e); cx -= (p.x - drag.x); cy -= (p.y - drag.y); drag = p; draw();
    };
    const up = () => { drag = null; pinch = null; };
    cv.addEventListener('touchstart', down, { passive: true }); cv.addEventListener('touchmove', move, { passive: false });
    cv.addEventListener('touchend', up); cv.addEventListener('mousedown', down);
    window.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
    cv.addEventListener('wheel', e => { e.preventDefault(); const nz = Math.max(3, Math.min(18, z + (e.deltaY < 0 ? 1 : -1))); if (nz === z) return; const f = 2 ** (nz - z); cx *= f; cy *= f; z = nz; draw(); opt.onMove && opt.onMove(); }, { passive: false });
  }
  const ro = window.ResizeObserver ? new ResizeObserver(() => draw()) : null; if (ro) ro.observe(box);
  return { draw, fit, center, set track(L) { pts = L; }, set me(p) { live = p; }, get zoom() { return z; },
    destroy() { dead = true; if (ro) ro.disconnect(); } };
}

// Miniatura del recorrido en SVG (sin teselas: se ve igual sin conexión y pesa nada)
function miniRoute(poly, color, w = 120, h = 72) {
  const P = typeof poly === 'string' ? decPoly(poly) : poly;
  if (!P || P.length < 2) return '';
  let la0 = 90, la1 = -90, lo0 = 180, lo1 = -180;
  for (const p of P) { la0 = Math.min(la0, p.lat); la1 = Math.max(la1, p.lat); lo0 = Math.min(lo0, p.lon); lo1 = Math.max(lo1, p.lon); }
  const mx = Math.cos((la0 + la1) / 2 * RAD);
  const sw = Math.max(1e-6, (lo1 - lo0) * mx), sh = Math.max(1e-6, la1 - la0);
  const s = Math.min((w - 10) / sw, (h - 10) / sh);
  const ox = (w - sw * s) / 2, oy = (h - sh * s) / 2;
  const d = simplify(P, 1e-5).map((p, i) => (i ? 'L' : 'M') + (ox + (p.lon - lo0) * mx * s).toFixed(1) + ' ' + (oy + (la1 - p.lat) * s).toFixed(1)).join(' ');
  return `<svg class="mini" viewBox="0 0 ${w} ${h}" aria-hidden="true"><path d="${d}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" opacity=".9"/></svg>`;
}

/* ---------- Grabación ---------- */
const LS = 'entreno-cardio';
let REC = null;     // { sport, start, pts, dist, moving, paused, splits, gain, lastFix }
let watch = null, lock = null, bar = null, tick = null, onUpd = null;

const recState = () => REC;
const movingMs = () => REC ? REC.moving + (REC.paused || !REC.lastT ? 0 : 0) : 0;

function saveRec() { try { localStorage.setItem(LS, JSON.stringify(REC)); } catch (e) {} }
function loadRec() { try { const r = JSON.parse(localStorage.getItem(LS) || 'null'); return r && r.pts ? r : null; } catch (e) { return null; } }
function clearRec() { try { localStorage.removeItem(LS); } catch (e) {} }

async function wakeOn() {
  try { if (navigator.wakeLock && !lock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } } catch (e) {}
}
function wakeOff() { try { if (lock) { lock.release(); lock = null; } } catch (e) {} }

function beep(n = 1) {
  try {
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const ac = beep.ac || (beep.ac = new C()); if (ac.state === 'suspended') ac.resume();
    for (let i = 0; i < n; i++) {
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + i * 0.22;
      o.frequency.value = 880; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18); o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + 0.2);
    }
  } catch (e) {}
}

function startRec(sport) {
  if (!navigator.geolocation) return A.toast('Este móvil no da la ubicación');
  REC = { sport, start: Date.now(), pts: [], dist: 0, moving: 0, gain: 0, paused: false, splits: [], lastKm: 0, gap: 0, acc: null, lastT: null, refAlt: null };
  beep(1); wakeOn(); startWatch(); showBar(); saveRec();
  A.go('#/cardio/grabar');
}

function startWatch() {
  if (watch != null || !navigator.geolocation) return;
  watch = navigator.geolocation.watchPosition(onFix, onGeoErr, { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
  if (!tick) tick = setInterval(() => { paint(); if (REC) saveRec(); }, 1000);
}
function stopWatch() {
  if (watch != null) { navigator.geolocation.clearWatch(watch); watch = null; }
  if (tick) { clearInterval(tick); tick = null; }
}
function onGeoErr(e) {
  if (!REC) return;
  REC.err = e.code === 1 ? 'Sin permiso de ubicación. Actívalo en Ajustes del iPhone › Safari.' : 'Buscando señal GPS…';
  paint();
}

function onFix(pos) {
  if (!REC || REC.paused) { if (REC) { REC.acc = pos.coords.accuracy; paint(); } return; }
  const c = pos.coords, t = pos.timestamp || Date.now();
  REC.acc = c.accuracy; REC.err = null;
  if (c.accuracy > 35) { paint(); return; }           // señal mala: no cuenta
  const p = { lat: c.latitude, lon: c.longitude, t, a: c.altitude == null ? null : c.altitude };
  const last = REC.pts[REC.pts.length - 1];
  if (last) {
    const dd = hav(last, p), dt = t - last.t;
    if (dt <= 0) return;
    const v = dd / (dt / 1000);
    if (v > (REC.sport === 'bike' ? 30 : 12)) return;  // salto imposible del GPS
    if (dt > 20000) REC.gap++;                         // hubo un corte (app en segundo plano)
    // Filtro de ruido: solo suma si el desplazamiento supera el error del GPS
    if (dd > Math.max(2, c.accuracy * 0.35)) {
      REC.dist += dd;
      if (v > 0.5) REC.moving += Math.min(dt, 20000);
      REC.pts.push(p);
      // desnivel positivo con histéresis, la altura del GPS es ruidosa
      if (p.a != null) { if (REC.refAlt == null) REC.refAlt = p.a; else if (p.a - REC.refAlt > 5) { REC.gain += p.a - REC.refAlt; REC.refAlt = p.a; } else if (p.a < REC.refAlt) REC.refAlt = p.a; }
      // parciales por kilómetro
      while (REC.dist >= (REC.lastKm + 1) * 1000) {
        REC.lastKm++;
        const prev = REC.splits.reduce((a, s) => a + s.s, 0);
        REC.splits.push({ km: REC.lastKm, s: Math.round(REC.moving / 1000) - prev });
        beep(2);
      }
    } else if (v <= 0.5) REC.lastT = t;
  } else { REC.pts.push(p); REC.refAlt = p.a; }
  paint();
}

function pauseRec(v) { if (!REC) return; REC.paused = v; if (v) wakeOff(); else wakeOn(); saveRec(); paint(); }

async function finishRec() {
  if (!REC) return;
  if (REC.dist < 100) { if (!await A.ask('Llevas menos de 100 m. ¿Descartar esta actividad?', 'Descartar', true)) return; return discardRec(); }
  const r = REC, clean = simplify(r.pts, 2e-5);
  const act = {
    id: A.uid(), sport: r.sport, start: r.start, end: Math.max(Date.now(), r.start + r.moving),
    moving: Math.max(1000, r.moving), dist: Math.round(r.dist), elev: Math.round(r.gain),
    splits: r.splits.slice(), poly: encPoly(clean), gps: 1, gap: r.gap || 0,
    name: autoName(r.sport, r.start)
  };
  db().cardio.push(act);
  A.save();
  stopWatch(); wakeOff(); REC = null; clearRec(); hideBar();
  beep(3);
  A.go('#/cardio/' + act.id);
}
async function discardRec() {
  if (!REC) return;
  stopWatch(); wakeOff(); REC = null; clearRec(); hideBar(); A.go('#/cardio');
}
function autoName(sport, t) {
  const h = new Date(t).getHours();
  const m = h < 6 ? 'de madrugada' : h < 12 ? 'de mañana' : h < 20 ? 'de tarde' : 'de noche';
  return SP(sport).label + ' ' + m;
}

/* ---------- Barra flotante mientras se graba ---------- */
function showBar() {
  if (!bar) {
    bar = document.createElement('a'); bar.id = 'cbar'; bar.href = '#/cardio/grabar';
    bar.innerHTML = '<div class="sp"><span class="n" id="cbarN"></span><span class="t" id="cbarT"></span></div><span class="go">Ver</span>';
    document.body.appendChild(bar);
  }
  bar.style.display = 'flex'; document.body.classList.add('hasbar');
}
function hideBar() { if (bar) bar.style.display = 'none'; if (!A.active) document.body.classList.remove('hasbar'); }

/* ---------- Pintado de la pantalla en vivo ---------- */
function paint() {
  if (!REC) return;
  if (bar && bar.style.display !== 'none') {
    const n = $('#cbarN'), t = $('#cbarT');
    if (n) n.textContent = SP(REC.sport).label + ' · ' + fkm(REC.dist);
    if (t) t.innerHTML = `<i class="ic ic-timer"></i> ${A.clock(REC.moving / 1000)}${REC.paused ? ' · en pausa' : ''}`;
  }
  if (bar) bar.style.display = (location.hash || '').startsWith('#/cardio/grabar') ? 'none' : 'flex';
  if (onUpd) onUpd();
}

/* ---------- Pantalla de grabación ---------- */
function renderLive(view) {
  A.setHeader(SP(REC.sport).label, false, '<button class="ib" data-a="cDiscard" aria-label="Descartar"><i class="ic ic-trash"></i></button>');
  view.innerHTML = `<div class="live">
    <div class="cmap big" id="cmap"></div>
    <div class="gpsb" id="gpsb"></div>
    <div class="bignum"><b id="cd">0,00</b><span>km</span></div>
    <div class="cstats">
      <div><span>Tiempo</span><b id="ct">0:00</b></div>
      <div><span>${SP(REC.sport).pace ? 'Ritmo min/km' : 'Veloc. km/h'}</span><b id="cp">–</b></div>
      <div><span>Desnivel</span><b id="cg">0 m</b></div>
    </div>
    <div id="csp"></div>
    <div class="grid2" style="margin-top:4px">
      <button class="btn btn-w" data-a="cPause" id="cpause">Pausa</button>
      <button class="btn btn-p btn-w" data-a="cFinish">Terminar</button>
    </div>
    <button class="btn btn-w" data-a="cLock" style="margin-top:8px"><i class="ic ic-lock"></i> Bloquear pantalla</button>
    <p class="xs mut" style="margin-top:10px">Mantén la pantalla encendida: si bloqueas el iPhone o cambias de app, el GPS deja de grabar.</p>
  </div>`;
  const map = makeMap($('#cmap'), { color: SP(REC.sport).color, still: true });
  let first = true;
  onUpd = () => {
    const d = $('#cd'); if (!d) { onUpd = null; return; }
    d.textContent = km(REC.dist);
    $('#ct').textContent = A.clock(REC.moving / 1000);
    $('#cp').textContent = SP(REC.sport).pace ? pace(REC.dist, REC.moving) : kmh(REC.dist, REC.moving);
    $('#cg').textContent = Math.round(REC.gain) + ' m';
    $('#cpause').textContent = REC.paused ? 'Reanudar' : 'Pausa';
    $('#cpause').classList.toggle('btn-ok', REC.paused);
    const g = $('#gpsb'), a = REC.acc;
    g.className = 'gpsb ' + (REC.err ? 'bad' : a == null ? '' : a <= 12 ? 'ok' : a <= 25 ? 'mid' : 'bad');
    g.innerHTML = REC.err ? `<i class="ic ic-alert"></i> ${esc(REC.err)}` : a == null ? '<i class="ic ic-alert"></i> Buscando GPS…'
      : `<i class="ic ic-target"></i> GPS ±${Math.round(a)} m${REC.paused ? ' · EN PAUSA' : ''}${REC.gap ? ` · ${REC.gap} corte${REC.gap > 1 ? 's' : ''}` : ''}`;
    $('#csp').innerHTML = REC.splits.length ? splitsHtml(REC.splits, REC.sport, true) : '';
    const L = REC.pts;
    if (L.length) { map.track = L; map.me = L[L.length - 1]; if (first) { map.center(L[0], 16); first = false; } else map.center(L[L.length - 1]); map.draw(); }
  };
  onUpd();
  view._leave = () => { map.destroy(); onUpd = null; };
}

// Overlay que evita toques accidentales con el móvil en el bolsillo
function lockScreen() {
  const o = document.createElement('div'); o.className = 'lockov';
  o.innerHTML = `<div class="lkin"><div class="xs mut">PANTALLA BLOQUEADA</div><b id="lkd">0,00</b><span>km</span>
    <div class="lkt" id="lkt">0:00</div><button class="btn btn-w" id="lkb">Mantén pulsado para desbloquear</button></div>`;
  document.body.appendChild(o);
  const show = () => { if (!REC) return; o.querySelector('#lkd').textContent = km(REC.dist); o.querySelector('#lkt').textContent = A.clock(REC.moving / 1000); };
  show(); const up = setInterval(show, 1000);
  let hold = null;
  const b = o.querySelector('#lkb');
  const go = () => { hold = setTimeout(() => { clearInterval(up); o.remove(); }, 1200); b.classList.add('hold'); };
  const stop = () => { clearTimeout(hold); b.classList.remove('hold'); };
  b.addEventListener('touchstart', go, { passive: true }); b.addEventListener('mousedown', go);
  ['touchend', 'touchcancel', 'mouseup', 'mouseleave'].forEach(e => b.addEventListener(e, stop));
}

/* ---------- Parciales por kilómetro ---------- */
function splitsHtml(splits, sport, live) {
  if (!splits || !splits.length) return '';
  const worst = Math.max(...splits.map(s => s.s)) || 1;
  const rows = splits.map(s => {
    const txt = SP(sport).pace ? pace(1000, s.s * 1000) : kmh(1000, s.s * 1000);
    return `<tr><td>${s.km}</td><td><span class="sbar" style="width:${Math.round(s.s / worst * 100)}%"></span></td><td><b>${txt}</b></td><td class="mut">${A.clock(s.s)}</td></tr>`;
  }).join('');
  return `<div class="card"><h3 style="margin:0 0 8px">Por kilómetro</h3>
    <table class="splits"><thead><tr><th>Km</th><th></th><th>${SP(sport).pace ? 'min/km' : 'km/h'}</th><th>Tiempo</th></tr></thead><tbody>${rows}</tbody></table>
    ${live ? '' : '<div class="xs mut" style="margin-top:6px">Barra más corta = kilómetro más rápido</div>'}</div>`;
}

/* ---------- Récords y totales ---------- */
// Mejor tiempo para una distancia dada, buscando la ventana más rápida dentro de cada actividad
function bestFor(acts, metres) {
  let best = null;
  for (const a of acts) {
    if (a.dist < metres || !a.splits || !a.splits.length) continue;
    // aproximación por parciales de 1 km (suficiente y no necesita el trazado completo)
    const n = Math.round(metres / 1000); if (n < 1 || a.splits.length < n) continue;
    for (let i = 0; i + n <= a.splits.length; i++) {
      const s = a.splits.slice(i, i + n).reduce((x, y) => x + y.s, 0);
      if (!best || s < best.s) best = { s, a };
    }
  }
  return best;
}
function totals(acts, from) {
  const L = from ? acts.filter(a => a.start >= from) : acts;
  return { n: L.length, dist: L.reduce((a, x) => a + x.dist, 0), time: L.reduce((a, x) => a + x.moving, 0), elev: L.reduce((a, x) => a + (x.elev || 0), 0) };
}
const allActs = () => (db().cardio || []).slice().sort((a, b) => b.start - a.start);
const kcal = a => { const w = weightKg(); return Math.round(SP(a.sport).met * w * (a.moving / 3600000)); };
function weightKg() {
  const L = (db().measures || []).filter(m => m.type === 'Peso corporal').sort((a, b) => b.date - a.date);
  return L.length ? L[0].value : 75;
}

/* ---------- Listado ---------- */
function renderList(view) {
  A.setHeader('Carrera y bici', '#/progreso', '<button class="ib" data-a="cNew" aria-label="Nueva actividad"><i class="ic ic-plus"></i></button>', 'CARDIO');
  const acts = allActs();
  const wk = totals(acts, A.weekStart(Date.now())), mo = totals(acts, Date.now() - 30 * DAY), all = totals(acts);
  const bySport = {};
  acts.forEach(a => { (bySport[a.sport] = bySport[a.sport] || []).push(a); });
  const prs = [[1000, '1 km'], [5000, '5 km'], [10000, '10 km'], [21097, 'Media maratón']]
    .map(([m, lb]) => { const b = bestFor(bySport.run || [], m); return b ? `<div><span>${lb}</span><b>${A.clock(b.s)}</b></div>` : ''; }).join('');
  const longest = acts.reduce((a, x) => !a || x.dist > a.dist ? x : a, null);

  view.innerHTML = `
    <div class="card hl"><div class="xs" style="opacity:.75;font-weight:700;letter-spacing:.1em">ESTA SEMANA</div>
      <div class="row" style="align-items:baseline;gap:8px"><b style="font-size:38px;letter-spacing:-.03em">${km(wk.dist)}</b><span style="font-size:17px;font-weight:700">km</span></div>
      <div class="mus"><span>${wk.n} actividad${wk.n === 1 ? '' : 'es'}</span><span>${A.dur(wk.time)}</span><span>${Math.round(wk.elev)} m desnivel</span></div></div>

    <div class="tiles">${sportList().map(s => `<button class="tile" data-a="cStart" data-s="${s}"><span class="tic ${SP(s).cls}"><i class="ic ic-${SP(s).ic}"></i></span><span><b>${SP(s).label}</b><span class="m">Empezar con GPS</span></span></button>`).join('')}</div>

    <div class="card"><h3 style="margin:0 0 10px">Totales</h3>
      <div class="stats3">
        <div><span>30 días</span><b>${fkm(mo.dist)}</b></div>
        <div><span>Histórico</span><b>${fkm(all.dist)}</b></div>
        <div><span>Tiempo total</span><b>${A.dur(all.time)}</b></div>
      </div>
      ${Object.keys(bySport).length > 1 ? `<div class="mus" style="margin-top:10px">${Object.entries(bySport).map(([s, L]) => `<span>${SP(s).label} · ${fkm(totals(L).dist)}</span>`).join('')}</div>` : ''}
    </div>

    ${prs || longest ? `<div class="card"><h3 style="margin:0 0 10px">Récords</h3><div class="stats3">${prs}${longest ? `<div><span>Más larga</span><b>${fkm(longest.dist)}</b></div>` : ''}</div>
      ${prs ? '<div class="xs mut" style="margin-top:8px">Mejor tramo seguido dentro de una misma carrera</div>' : ''}</div>` : ''}

    ${acts.length ? `<h3 style="margin:18px 0 10px">Actividades</h3>${acts.map(actCard).join('')}` :
      '<div class="empty">Todavía no has grabado ninguna salida.<div class="sm" style="margin-top:6px">Dale a un deporte de arriba y sal a la calle.</div></div>'}
    <button class="btn btn-w" data-a="cImport" style="margin-top:10px"><i class="ic ic-import"></i> Importar un GPX</button>`;
}

function actCard(a) {
  const s = SP(a.sport);
  return `<div class="card acard" data-a="cOpen" data-id="${esc(a.id)}">
    <div class="row" style="gap:12px;align-items:flex-start">
      <div class="sp" style="min-width:0">
        <div class="row" style="gap:6px"><span class="tag ${s.cls}"><i class="ic ic-${s.ic}"></i> ${s.label}</span>${a.gps ? '' : '<span class="tag">Manual</span>'}</div>
        <h3 style="margin:8px 0 2px">${esc(a.name || s.label)}</h3>
        <div class="xs mut">${A.fdt(a.start)}</div>
        <div class="mus"><span class="c-lime">${fkm(a.dist)}</span><span>${A.clock(a.moving / 1000)}</span><span>${speedTxt(a.sport, a.dist, a.moving)}</span>${a.elev ? `<span>${Math.round(a.elev)} m+</span>` : ''}</div>
      </div>
      ${a.poly ? miniRoute(a.poly, s.color) : ''}
    </div></div>`;
}

/* ---------- Detalle ---------- */
function renderDetail(view, id) {
  const a = (db().cardio || []).find(x => x.id === id);
  if (!a) return A.go('#/cardio');
  const s = SP(a.sport), P = a.poly ? decPoly(a.poly) : [];
  A.setHeader(a.name || s.label, '#/cardio', '<button class="ib" data-a="cMenu" data-id="' + esc(a.id) + '" aria-label="Opciones"><i class="ic ic-dots"></i></button>', s.label.toUpperCase());
  const best = a.splits && a.splits.length ? a.splits.reduce((x, y) => y.s < x.s ? y : x) : null;
  view.innerHTML = `
    ${P.length > 1 ? '<div class="cmap" id="cmap"></div>' : ''}
    <div class="card"><div class="row" style="align-items:baseline;gap:8px"><b style="font-size:40px;letter-spacing:-.03em">${km(a.dist)}</b><span style="font-size:17px;font-weight:700;color:var(--mut)">km</span></div>
      <div class="xs mut">${A.fdt(a.start)}</div>
      <div class="stats3" style="margin-top:14px">
        <div><span>Tiempo en marcha</span><b>${A.clock(a.moving / 1000)}</b></div>
        <div><span>${speedLabel(a.sport)} medio</span><b>${speedTxt(a.sport, a.dist, a.moving)}</b></div>
        <div><span>Desnivel +</span><b>${Math.round(a.elev || 0)} m</b></div>
        <div><span>Tiempo total</span><b>${A.clock((a.end - a.start) / 1000)}</b></div>
        <div><span>Mejor km</span><b>${best ? (s.pace ? pace(1000, best.s * 1000) : kmh(1000, best.s * 1000)) : '–'}</b></div>
        <div><span>Calorías aprox.</span><b>${kcal(a)}</b></div>
      </div>
      ${a.gap ? `<div class="cue" style="margin-top:12px"><i class="ic ic-alert"></i> Hubo ${a.gap} corte${a.gap > 1 ? 's' : ''} de GPS (la app se quedó en segundo plano). La distancia puede quedarse algo corta.</div>` : ''}
    </div>
    ${splitsHtml(a.splits, a.sport)}
    ${a.splits && a.splits.length > 2 ? `<div class="card"><h3 style="margin:0 0 8px">${speedLabel(a.sport)} por kilómetro</h3>${paceChart(a)}</div>` : ''}
    ${a.note ? `<div class="card"><h3 style="margin:0 0 6px">Notas</h3><div class="sm">${esc(a.note)}</div></div>` : ''}
    <div class="grid2"><button class="btn btn-w" data-a="cGpx" data-id="${esc(a.id)}"><i class="ic ic-download"></i> Exportar GPX</button>
      <button class="btn btn-w" data-a="cNote" data-id="${esc(a.id)}"><i class="ic ic-pencil"></i> Añadir nota</button></div>`;
  if (P.length > 1) { const m = makeMap($('#cmap'), { color: s.color }); m.fit(P); view._leave = () => m.destroy(); }
}
function paceChart(a) {
  const pts = a.splits.map(s => ({ x: s.km, y: SP(a.sport).pace ? s.s / 60 : 3600 / s.s }));
  return A.lineChart(pts, { color: SP(a.sport).color, xfmt: v => 'km ' + Math.round(v), inv: SP(a.sport).pace });
}

/* ---------- Entrada manual, GPX ---------- */
function manualModal() {
  const d = new Date(), pad = n => String(n).padStart(2, '0');
  const m = A.modal(`<div class="grab"></div><h2 style="margin:0 0 14px">Actividad manual</h2>
    <label class="sm mut">Deporte</label><select id="ms">${sportList().map(s => `<option value="${s}">${SP(s).label}</option>`).join('')}</select>
    <label class="sm mut">Fecha</label><input type="date" id="md" value="${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}">
    <div class="grid2"><div><label class="sm mut">Distancia (km)</label><input type="text" inputmode="decimal" id="mk" placeholder="5"></div>
      <div><label class="sm mut">Tiempo (min)</label><input type="text" inputmode="decimal" id="mt" placeholder="30"></div></div>
    <button class="btn btn-p btn-w" id="mok" style="margin-top:14px">Guardar</button>`);
  m.querySelector('#mok').onclick = () => {
    const dist = A.num($('#mk', m).value) * 1000, mins = A.num($('#mt', m).value);
    if (!dist || !mins) return A.toast('Pon distancia y tiempo');
    const sport = $('#ms', m).value, start = new Date($('#md', m).value + 'T12:00').getTime();
    db().cardio.push({ id: A.uid(), sport, start, end: start + mins * 60000, moving: Math.round(mins * 60000), dist: Math.round(dist), elev: 0, splits: [], poly: '', gps: 0, name: autoName(sport, start) });
    A.save(); A.closeModal(); A.go('#/cardio');
  };
}

function importGpx() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.gpx,application/gpx+xml';
  inp.onchange = async () => {
    const f = inp.files && inp.files[0]; if (!f) return;
    try {
      const xml = new DOMParser().parseFromString(await f.text(), 'application/xml');
      if (xml.querySelector('parsererror')) throw new Error('mal');
      const nodes = [...xml.getElementsByTagName('trkpt')];
      if (nodes.length < 2) return A.toast('Ese GPX no tiene recorrido');
      const pts = nodes.map(n => { const tt = n.getElementsByTagName('time')[0], el = n.getElementsByTagName('ele')[0];
        return { lat: +n.getAttribute('lat'), lon: +n.getAttribute('lon'), t: tt ? Date.parse(tt.textContent) : 0, a: el ? +el.textContent : null }; })
        .filter(p => isFinite(p.lat) && isFinite(p.lon));
      let dist = 0, gain = 0, ref = pts[0].a, splits = [], lastKm = 0;
      for (let i = 1; i < pts.length; i++) {
        dist += hav(pts[i - 1], pts[i]);
        const a = pts[i].a; if (a != null) { if (ref == null) ref = a; else if (a - ref > 5) { gain += a - ref; ref = a; } else if (a < ref) ref = a; }
        while (dist >= (lastKm + 1) * 1000 && pts[i].t && pts[0].t) {
          lastKm++; const prev = splits.reduce((x, y) => x + y.s, 0);
          splits.push({ km: lastKm, s: Math.round((pts[i].t - pts[0].t) / 1000) - prev });
        }
      }
      const t0 = pts[0].t || Date.now(), t1 = pts[pts.length - 1].t || t0 + dist / 3;
      const name = (xml.getElementsByTagName('name')[0] || {}).textContent || '';
      const type = (xml.getElementsByTagName('type')[0] || {}).textContent || '';
      const sport = /bike|cycl|bici/i.test(type + name) ? 'bike' : /walk|hike|camin/i.test(type + name) ? 'walk' : 'run';
      db().cardio.push({ id: A.uid(), sport, start: t0, end: t1, moving: Math.max(1000, t1 - t0), dist: Math.round(dist), elev: Math.round(gain),
        splits, poly: encPoly(simplify(pts, 2e-5)), gps: 1, name: (name || autoName(sport, t0)).slice(0, 60) });
      A.save(); A.toast('Actividad importada'); A.go('#/cardio');
    } catch (e) { A.toast('No he podido leer ese GPX'); }
  };
  inp.click();
}

function exportGpx(a) {
  const P = a.poly ? decPoly(a.poly) : [];
  if (!P.length) return A.toast('Esta actividad no tiene recorrido');
  const step = (a.end - a.start) / Math.max(1, P.length - 1);
  const body = P.map((p, i) => `<trkpt lat="${p.lat.toFixed(6)}" lon="${p.lon.toFixed(6)}"><time>${new Date(a.start + i * step).toISOString()}</time></trkpt>`).join('\n');
  const gpx = `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Entreno" xmlns="http://www.topografix.com/GPX/1/1">\n<trk><name>${esc(a.name || SP(a.sport).label)}</name><type>${a.sport}</type><trkseg>\n${body}\n</trkseg></trk></gpx>`;
  const url = URL.createObjectURL(new Blob([gpx], { type: 'application/gpx+xml' }));
  const link = document.createElement('a'); link.href = url;
  link.download = (a.name || 'actividad').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-') + '.gpx';
  document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/* ---------- Registro en la app ---------- */
X.routes.cardio = parts => {
  const v = A.view;
  if (v._leave) { v._leave(); v._leave = null; }
  if (parts[1] === 'grabar') { if (!REC) return A.go('#/cardio'); return renderLive(v); }
  if (parts[1]) return renderDetail(v, parts[1]);
  renderList(v);
};
X.nav.cardio = 'progreso';

Object.assign(X.actions, {
  cStart: d => startRec(d.s),
  cPause: () => pauseRec(!REC.paused),
  cFinish: () => finishRec(),
  cLock: () => lockScreen(),
  cDiscard: async () => { if (await A.ask('¿Descartar esta actividad? No se guardará nada.', 'Descartar', true)) discardRec(); },
  cOpen: d => A.go('#/cardio/' + d.id),
  cGpx: d => { const a = db().cardio.find(x => x.id === d.id); if (a) exportGpx(a); },
  cImport: () => importGpx(),
  cNew: () => newModal(),
  cNote: async d => { const a = db().cardio.find(x => x.id === d.id); if (!a) return;
    const t = await A.askText('Nota de la actividad', a.note || ''); if (t == null) return; a.note = t.slice(0, 400); A.save(); A.route(); },
  cMenu: d => {
    const a = db().cardio.find(x => x.id === d.id); if (!a) return;
    const m = A.modal(`<div class="grab"></div><div class="list">
      <div class="it" data-x="ren"><i class="ic ic-pencil"></i> <span class="sp">Cambiar el nombre</span></div>
      <div class="it" data-x="sp"><i class="ic ic-swap"></i> <span class="sp">Cambiar de deporte</span></div>
      <div class="it" data-x="gpx"><i class="ic ic-download"></i> <span class="sp">Exportar GPX</span></div>
      <div class="it" data-x="del" style="color:var(--bad)"><i class="ic ic-trash"></i> <span class="sp">Borrar actividad</span></div></div>`);
    m.onclick = async e => {
      const x = e.target.closest('[data-x]'); if (!x) return; A.closeModal();
      if (x.dataset.x === 'ren') { const t = await A.askText('Nombre', a.name || ''); if (t) { a.name = t.slice(0, 60); A.save(); A.route(); } }
      if (x.dataset.x === 'gpx') exportGpx(a);
      if (x.dataset.x === 'sp') { const mm = A.modal(`<div class="grab"></div><h2 style="margin:0 0 12px">Deporte</h2><div class="list">${sportList().map(s => `<div class="it" data-s="${s}"><i class="ic ic-${SP(s).ic}"></i> <span class="sp">${SP(s).label}</span></div>`).join('')}</div>`);
        mm.onclick = ev => { const y = ev.target.closest('[data-s]'); if (!y) return; a.sport = y.dataset.s; A.save(); A.closeModal(); A.route(); }; }
      if (x.dataset.x === 'del' && await A.ask('¿Borrar esta actividad?', 'Borrar', true)) { db().cardio = db().cardio.filter(y => y.id !== a.id); A.save(); A.go('#/cardio'); }
    };
  }
});

function newModal() {
  const m = A.modal(`<div class="grab"></div><h2 style="margin:0 0 14px">Nueva actividad</h2><div class="sheet">
    ${sportList().map(s => `<button class="opt" data-s="${s}"><span class="oic ${SP(s).cls}"><i class="ic ic-${SP(s).ic}"></i></span><span class="sp"><b>${SP(s).label}</b><span class="m">Grabar con GPS</span></span></button>`).join('')}
    <button class="opt" data-x="man"><span class="oic"><i class="ic ic-pencil"></i></span><span class="sp"><b>A mano</b><span class="m">Cinta, bici estática o una salida de antes</span></span></button>
    <button class="opt" data-x="gpx"><span class="oic"><i class="ic ic-import"></i></span><span class="sp"><b>Importar GPX</b><span class="m">Desde Strava, Garmin o el reloj</span></span></button></div>`);
  m.onclick = e => { const x = e.target.closest('[data-s],[data-x]'); if (!x) return; A.closeModal();
    if (x.dataset.s) return startRec(x.dataset.s);
    if (x.dataset.x === 'man') return manualModal();
    if (x.dataset.x === 'gpx') return importGpx(); };
}

// Hueco en la hoja "Entrenar" del botón central
on('fabSheet', () => `<button class="opt" data-a="cNew"><span class="oic c-sky"><i class="ic ic-run"></i></span><span class="sp"><b>Correr o bici</b><span class="m">Grabar por GPS con mapa</span></span></button>`);
// Acceso desde Progreso › Cuerpo
on('progTiles', () => {
  const wk = totals(allActs(), A.weekStart(Date.now()));
  return `<a class="tile" href="#/cardio"><span class="tic c-sky"><i class="ic ic-run"></i></span><span><b>Carrera y bici</b><span class="m">${wk.dist ? fkm(wk.dist) + ' esta semana' : 'Grabar por GPS'}</span></span></a>`;
});
// Resumen de la semana en Inicio
on('inicioMid', () => {
  const wk = totals(allActs(), A.weekStart(Date.now()));
  if (!wk.n) return '';
  return `<a class="card" href="#/cardio" style="display:block;text-decoration:none;color:inherit"><div class="row"><div class="sp"><div class="xs mut">CARDIO ESTA SEMANA</div>
    <b style="font-size:24px">${fkm(wk.dist)}</b><div class="xs mut">${wk.n} salida${wk.n === 1 ? '' : 's'} · ${A.dur(wk.time)}</div></div><span class="tic c-sky"><i class="ic ic-run"></i></span></div></a>`;
});

// Normaliza y recupera una grabación interrumpida
X.onLogin.push(() => {
  const d = db(); if (d && !d.cardio) d.cardio = [];
  const r = loadRec();
  if (r && r.pts && r.pts.length && Date.now() - r.start < 2 * DAY) {
    REC = r; REC.paused = true; showBar(); startWatch();
    A.toast('Tenías una salida a medias, está en pausa');
  }
});
X.onLogout.push(() => { stopWatch(); wakeOff(); REC = null; hideBar(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && REC && !REC.paused) wakeOn(); });

A.Cardio = { SPORTS, totals, allActs, pace, kmh, fkm, speedTxt, miniRoute, decPoly, encPoly, bestFor, get rec() { return recState(); } };
void movingMs;
})();
