# Carrera y bici por GPS: grabación, parciales, mapa, guardado y GPX (puerto 8790, base vacía)
import json, urllib.request
from playwright.sync_api import sync_playwright
U = 'http://localhost:8790'
ok = lambda n, c, e='': print(('OK  ' if c else 'FALLO ') + n, e)

def api(p, b=None, tok=None):
    h = {'Content-Type': 'application/json'}
    if tok: h['Authorization'] = 'Bearer ' + tok
    r = urllib.request.Request(U + '/api' + p, data=json.dumps(b).encode() if b is not None else None, headers=h,
                               method='POST' if b is not None else 'GET')
    with urllib.request.urlopen(r) as x: return json.loads(x.read())

a = api('/register', {'email': 'a@t.com', 'name': 'Pablo', 'pass': 'secreto1'})

# GPS falso: controlamos la hora de cada posición para simular una carrera entera en un instante
FAKE = """
navigator.geolocation.watchPosition = (cb) => { window.__fix = (lat, lon, t, acc, alt) =>
  cb({ coords: { latitude: lat, longitude: lon, accuracy: acc == null ? 5 : acc, altitude: alt === undefined ? null : alt }, timestamp: t }); return 7; };
navigator.geolocation.clearWatch = () => {};
navigator.wakeLock = undefined;
"""
# 5 km hacia el norte a 3 m/s, una posición por segundo
RUN = """([n, ms, alt]) => { const t0 = Date.now(); let lat = 39.47, lon = -0.376;
  for (let i = 0; i < n; i++) { lat += ms * Math.cos(i / 120) / 111000; lon += ms * Math.sin(i / 120) / 85900;
    window.__fix(lat, lon, t0 + i * 1000, 5, alt ? 100 + Math.sin(i / 50) * 30 : undefined); }
  return 1; }"""

with sync_playwright() as pw:
    b = pw.chromium.launch(); c = b.new_context(viewport={'width': 390, 'height': 780}, is_mobile=True, has_touch=True,
                                                service_workers='block')
    c.add_init_script(FAKE)
    p = c.new_page(); errs = []
    p.on('pageerror', lambda e: errs.append(str(e)))
    p.goto(U); p.fill('input[name=email]', 'a@t.com'); p.fill('input[name=pass]', 'secreto1'); p.tap('#authf button'); p.wait_for_timeout(1500)

    # --- la pantalla existe y se llega desde Progreso ---
    p.goto(U + '/#/progreso'); p.wait_for_timeout(600)
    ok('acceso desde Progreso › Cuerpo', p.locator('a.tile[href="#/cardio"]').count() == 1)
    p.goto(U + '/#/cardio'); p.wait_for_timeout(600)
    ok('pantalla de cardio vacía', 'Todavía no has grabado' in p.inner_text('#view'))
    ok('botones de deporte', p.locator('[data-a=cStart]').count() == 4)

    # --- grabar una carrera de 5 km ---
    p.tap('[data-a=cStart][data-s=run]'); p.wait_for_timeout(500)
    ok('empieza a grabar', p.evaluate('location.hash') == '#/cardio/grabar')
    p.evaluate(RUN, [3340, 3, 1]); p.wait_for_timeout(1500)
    dist = p.evaluate('App.Cardio.rec.dist')
    ok('distancia correcta', 9900 < dist < 10100, round(dist))
    ok('tiempo en marcha correcto', 3250 < p.evaluate('App.Cardio.rec.moving') / 1000 < 3400, p.evaluate('App.Cardio.rec.moving') / 1000)
    ok('10 parciales de 1 km', p.evaluate('App.Cardio.rec.splits.length') == 10, p.evaluate('JSON.stringify(App.Cardio.rec.splits)'))
    ok('ritmo en pantalla', '5:3' in p.inner_text('#cp'), p.inner_text('#cp'))
    ok('km en pantalla con 2 decimales', p.inner_text('#cd').startswith('9,9') or p.inner_text('#cd').startswith('10,0'), p.inner_text('#cd'))
    ok('desnivel acumulado', p.evaluate('App.Cardio.rec.gain') > 0, p.evaluate('Math.round(App.Cardio.rec.gain)'))
    ok('el mapa dibuja sin fallar', p.evaluate("(()=>{const c=document.querySelector('.cmapc');return c&&c.width>0})()"))
    ok('indicador de GPS', 'GPS' in p.inner_text('#gpsb'), p.inner_text('#gpsb'))

    # --- pausa: deja de contar ---
    p.tap('[data-a=cPause]'); p.wait_for_timeout(300)
    t0 = p.evaluate('Date.now()')
    p.evaluate("([t])=>{for(let i=0;i<20;i++) window.__fix(39.60+i*0.0001,-0.376,t+i*1000,5)}", [t0 + 2000000])
    p.wait_for_timeout(300)
    ok('en pausa no suma distancia', abs(p.evaluate('App.Cardio.rec.dist') - dist) < 1)
    p.tap('[data-a=cPause]'); p.wait_for_timeout(300)

    # --- posiciones malas que hay que descartar ---
    t1 = p.evaluate('Date.now()') + 3000000
    p.evaluate("([t])=>{window.__fix(39.9,-0.376,t,200); window.__fix(39.9,-0.376,t+1000,5)}", [t1])
    p.wait_for_timeout(300)
    ok('descarta señal mala y saltos imposibles', abs(p.evaluate('App.Cardio.rec.dist') - dist) < 2, round(p.evaluate('App.Cardio.rec.dist')))

    # --- bloqueo de pantalla ---
    p.tap('[data-a=cLock]'); p.wait_for_timeout(400)
    ok('pantalla de bloqueo con los datos puestos', p.locator('.lockov').count() == 1 and '9,' in p.inner_text('.lockov') or '10,' in p.inner_text('.lockov'), p.inner_text('.lockov').replace(chr(10), ' ')[:70])
    p.evaluate("document.querySelector('.lockov').remove()")

    # --- terminar y guardar ---
    p.tap('[data-a=cFinish]'); p.wait_for_timeout(1500)
    ok('abre el detalle', p.evaluate('location.hash').startswith('#/cardio/'), p.evaluate('location.hash'))
    txt = p.inner_text('#view').lower()
    ok('detalle con distancia, ritmo y parciales', 'por kilómetro' in txt and 'tiempo en marcha' in txt and 'mejor km' in txt)
    ok('tiempo total coherente', 'tiempo total' in txt)
    ok('no queda grabación a medias', p.evaluate('!App.Cardio.rec') and p.evaluate("!localStorage.getItem('entreno-cardio')"))
    act = p.evaluate('App.db.cardio[0]')
    ok('recorrido guardado comprimido', 30 < len(act['poly']) < 6000, len(act['poly']))
    ok('el recorrido decodifica igual', p.evaluate("(()=>{const P=App.Cardio.decPoly(App.db.cardio[0].poly);return P.length>5 && Math.abs(P[0].lat-39.47)<0.001})()"))

    # --- el servidor lo devuelve intacto ---
    p.wait_for_timeout(2500)
    d = api('/data', tok=a['token'])['data']
    ok('guardado en el servidor', len(d.get('cardio', [])) == 1 and d['cardio'][0]['poly'] == act['poly'])
    ok('distancia intacta tras el servidor', abs(d['cardio'][0]['dist'] - act['dist']) < 1)

    # --- listado, miniatura y récords ---
    p.goto(U + '/#/cardio'); p.wait_for_timeout(700)
    t = p.inner_text('#view')
    ok('aparece en el listado', 'Carrera' in t and ' km' in t)
    ok('miniatura del recorrido', p.locator('svg.mini').count() == 1)
    ok('récords de 1, 5 y 10 km', all(x in t.lower() for x in ('1 km', '5 km', '10 km')))
    ok('totales de la semana', 'ESTA SEMANA' in t)

    # --- en Inicio sale el resumen ---
    p.goto(U + '/#/inicio'); p.wait_for_timeout(600)
    ok('resumen en Inicio', 'CARDIO ESTA SEMANA' in p.inner_text('#view'))

    # --- entrada manual ---
    p.goto(U + '/#/cardio'); p.wait_for_timeout(500)
    p.tap('[data-a=cNew]'); p.wait_for_timeout(400)
    p.tap('#modal [data-x=man]'); p.wait_for_timeout(400)
    p.select_option('#modal #ms', 'bike'); p.fill('#modal #mk', '30'); p.fill('#modal #mt', '60')
    p.tap('#modal #mok'); p.wait_for_timeout(800)
    ok('actividad manual guardada', p.evaluate('App.db.cardio.length') == 2)
    ok('la bici se mide en km/h', 'km/h' in p.inner_text('#view') and 'Bici' in p.inner_text('#view'))

    # --- GPX ---
    p.goto(U + '/#/cardio/' + act['id']); p.wait_for_timeout(700)
    with p.expect_download() as dl:
        p.tap('[data-a=cGpx]')
    f = dl.value
    gpx = open(f.path()).read()
    ok('exporta GPX válido', gpx.startswith('<?xml') and gpx.count('<trkpt') > 5 and '</gpx>' in gpx, f.suggested_filename)

    ok('sin errores de JavaScript', not errs, errs[:3])
    b.close()
