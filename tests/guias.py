# Rutinas según las guías: series directas e indirectas, rangos por nivel y rediseño (puerto 8790, base vacía)
import json, urllib.request
from playwright.sync_api import sync_playwright
U = 'http://localhost:8790'
ok = lambda n, c, e='': print(('OK  ' if c else 'FALLO ') + n, e, flush=True)
r = urllib.request.Request(U + '/api/register', data=json.dumps({'email': 'a@t.com', 'name': 'Pablo', 'pass': 'secreto1'}).encode(),
                           headers={'Content-Type': 'application/json'})
urllib.request.urlopen(r)

with sync_playwright() as p0:
    b = p0.chromium.launch(); c = b.new_context(viewport={'width': 390, 'height': 800}, is_mobile=True, has_touch=True, service_workers='block')
    p = c.new_page(); p.set_default_timeout(15000); errs = []; p.on('pageerror', lambda e: errs.append(str(e)))
    p.goto(U); p.wait_for_selector('input[name=email]')
    p.fill('input[name=email]', 'a@t.com'); p.fill('input[name=pass]', 'secreto1'); p.click('#authf button'); p.wait_for_timeout(2000)

    # --- la tabla de la guía está cargada ---
    g = p.evaluate('App.Programa.GUIA')
    ok('tabla de la guía con los 11 músculos', len(g) == 11 and g['Espalda']['i'] == [12, 20] and g['Bíceps']['p'] == [6, 8], len(g))
    ok('rangos por nivel distintos', p.evaluate("JSON.stringify(App.Programa.bandaDe('Pecho','p'))") == '[9,12]'
       and p.evaluate("JSON.stringify(App.Programa.bandaDe('Pecho','a'))") == '[14,22]')

    # --- el conteo separa directo de indirecto ---
    SETUP = """() => {
      const ex = n => App.db.exercises.find(e => e.name === n) || App.db.exercises.find(e => (e.secondary||'').includes('Bíceps') && App.Programa.grp(e.muscle) === 'Espalda');
      const remo = App.db.exercises.find(e => App.Programa.grp(e.muscle) === 'Espalda' && (e.secondary||'').includes('Bíceps'));
      const curl = App.db.exercises.find(e => e.muscle === 'Bíceps');
      const it = (e, n) => ({ exId: e.id, rest: 90, target: { reps: '6-10', rir: '2', rpe: '' }, cue: '', ss: '',
        sets: [...Array(n)].map(() => ({ type: 'N', kg: 40, reps: 10 })) });
      App.db.folders = ['Plan'];
      App.db.routines = [{ id: 'r1', name: 'Día A', folder: 'Plan', items: [it(remo, 10), it(curl, 2)] }];
      App.save();
      return { remo: remo.name, curl: curl.name, sec: remo.secondary };
    }"""
    ids = p.evaluate(SETUP); p.wait_for_timeout(400)
    V = p.evaluate("(()=>{const v=App.Programa.volumen(App.db.routines);return {bi:v['Bíceps'],esp:v['Espalda']}})()")
    ok('espalda: 10 directas', V['esp']['dir'] == 10 and V['esp']['ind'] == 0, V['esp'])
    ok('bíceps: 2 directas + 10 indirectas del remo', V['bi']['dir'] == 2 and V['bi']['ind'] == 10, V['bi'])
    ok('las indirectas valen la mitad (2 + 5 = 7)', V['bi']['eff'] == 7, V['bi']['eff'])

    # --- el validador usa los rangos de la guía y nombra lo indirecto ---
    txt = p.evaluate("App.Programa.validate(App.db.routines.filter(r=>r.folder==='Plan'),{level:'intermedio'}).map(x=>x.t).join(' | ')")
    ok('avisa del bíceps citando directas e indirectas', 'Bíceps' in txt and 'indirectas' in txt, '')
    ok('menciona el rango de la guía', 'de la guía' in txt, '')

    # --- rangos de repeticiones de la guía ---
    ok('abdominales no bajan de 8 reps', p.evaluate("App.Programa.repsGuia('Abdominales','3-6')") .startswith('8'), p.evaluate("App.Programa.repsGuia('Abdominales','3-6')"))
    ok('antebrazo sube a repeticiones altas', p.evaluate("App.Programa.repsGuia('Antebrazos','6-10')").startswith('12'), p.evaluate("App.Programa.repsGuia('Antebrazos','6-10')"))
    ok('lo que ya está dentro no se toca', p.evaluate("App.Programa.repsGuia('Pecho','6-10')") == '6-10')

    # --- el rediseño corrige el volumen ---
    res = p.evaluate("""(()=>{const prof={goal:'hipertrofia',level:'intermedio',place:'gimnasio',avoid:[]};
      const out = App.Programa.redesign(App.db.routines.filter(r=>r.folder==='Plan'), prof);
      const v = App.Programa.volumen(out.routines);
      return { log: out.log, esp: v['Espalda'].eff, bi: v['Bíceps'].eff, nEj: out.routines[0].items.length };})()""")
    ok('el rediseño explica lo que cambia', len(res['log']) > 0, res['log'][:3])
    ok('un solo día no inventa músculos nuevos', res['nEj'] <= 2, res['log'])
    ok('quita el curl porque el remo ya cubre el bíceps', any('cubren' in x for x in res['log']), res['log'])
    ok('la espalda del día baja a su parte del rango', 4 <= res['esp'] <= 10, res['esp'])
    ok('el bíceps del día queda en su parte del rango', 3 <= res['bi'] <= 6, res['bi'])
    ok('no toca el original hasta aplicar', p.evaluate("App.db.routines[0].items[0].sets.length") == 10)

    # --- un plan generado ya cuadra con las guías ---
    gen = p.evaluate("""(()=>{const prof={goal:'hipertrofia',level:'intermedio',days:4,min:70,place:'gimnasio',avoid:[],focus:''};
      const R = App.Programa.generate(prof); const v = App.Programa.volumen(R); const out = {};
      for (const m of Object.keys(App.Programa.GUIA)) { const b = App.Programa.bandaDe(m,'i'); out[m] = [v[m]?Math.round(v[m].eff*10)/10:0, b[0], b[1]]; }
      return { out, dias: R.length, avisos: App.Programa.validate(R, prof).filter(x=>!x.ok).map(x=>x.t) };})()""")
    fuera = [m for m, (e, lo, hi) in gen['out'].items() if e < lo or e > hi]
    ok('plan de 4 días', gen['dias'] == 4)
    ok('todos los músculos de la guía dentro de rango', not fuera, {m: gen['out'][m] for m in fuera})
    ok('sin avisos de volumen', not [a for a in gen['avisos'] if 'guía' in a], [a for a in gen['avisos'] if 'guía' in a][:3])

    # --- la pantalla enseña directo e indirecto ---
    p.goto(U + '/#/rutinas'); p.wait_for_timeout(900)
    p.evaluate("() => App.go('#/rutina/r1')"); p.wait_for_timeout(900)
    t = p.inner_text('#view')
    ok('el editor enseña el reparto', 'Bíceps' in t or 'Espalda' in t, '')
    ok('sin errores de JavaScript', not errs, errs[:3])
    b.close()
