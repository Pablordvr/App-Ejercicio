# Ejercicios que te dejas sin hacer: pasarlos al próximo día que toque ese músculo (puerto 8790, base vacía)
import json, urllib.request
from playwright.sync_api import sync_playwright
U = 'http://localhost:8790'
ok = lambda n, c, e='': print(('OK  ' if c else 'FALLO ') + n, e, flush=True)
r = urllib.request.Request(U + '/api/register', data=json.dumps({'email': 'a@t.com', 'name': 'Pablo', 'pass': 'secreto1'}).encode(),
                           headers={'Content-Type': 'application/json'})
urllib.request.urlopen(r)

# Programa de 3 días como el del ejemplo: A pecho+bíceps, B pierna, C espalda
SETUP = """() => {
  const ex = m => App.db.exercises.find(e => e.muscle === m && e.name);
  const it = e => ({ exId: e.id, rest: 90, target: null, cue: '', ss: '', sets: [{type:'N',kg:40,reps:10},{type:'N',kg:40,reps:10}] });
  const P = ex('Pecho'), B = ex('Bíceps'), Q = ex('Cuádriceps'), E = ex('Espalda') || ex('Dorsales'), T = ex('Tríceps');
  App.db.folders = ['Plan']; App.db.routines = [
    { id:'rA', name:'Día A', folder:'Plan', items:[it(P), it(T), it(B)] },
    { id:'rB', name:'Día B', folder:'Plan', items:[it(Q)] },
    { id:'rC', name:'Día C', folder:'Plan', items:[it(E)] }];
  App.save();
  return { pecho:P.id, bi:B.id, cua:Q.id, esp:E.id, tri:T.id, biName:B.name, espName:E.name, triName:T.name };
}"""

with sync_playwright() as pw:
    b = pw.chromium.launch(); c = b.new_context(viewport={'width': 390, 'height': 800}, is_mobile=True, has_touch=True, service_workers='block')
    p = c.new_page(); p.set_default_timeout(12000); errs = []; p.on('pageerror', lambda e: errs.append(str(e)))
    def start(name, i, rid):   # empieza una rutina, descartando el entreno en curso si lo hay
        p.evaluate("([n,i,r]) => { App.startWorkout(n, App.db.routines[i].items, r) }", [name, i, rid]); p.wait_for_timeout(500)
        if p.locator('#modal [data-q=yes]').count(): p.click('#modal [data-q=yes]'); p.wait_for_timeout(500)
        p.wait_for_timeout(500)
    p.goto(U); p.wait_for_selector('input[name=email]')
    p.fill('input[name=email]', 'a@t.com'); p.fill('input[name=pass]', 'secreto1')
    p.click('#authf button'); p.wait_for_timeout(2000)
    ids = p.evaluate(SETUP); p.wait_for_timeout(500)

    # el músculo elegido es el del ejemplo: bíceps va con espalda, no con pierna
    ok('bíceps y espalda son de la misma familia', p.evaluate("App.Programa.famOf('Bíceps') === App.Programa.famOf('Espalda')"))
    ok('bíceps no va con pierna', p.evaluate("App.Programa.famOf('Bíceps') !== App.Programa.famOf('Cuádriceps')"))
    ok('el día sugerido para el bíceps es el C', p.evaluate("App.Programa.pickDay(App.db.routines[0].items[2].exId, App.db.routines[0]).name") == 'Día C')

    # --- Día A: se hace el pecho y se deja el bíceps ---
    start('Día A', 0, 'rA')
    p.evaluate("() => { App.active.items[0].sets.forEach(s => { s.kg=40; s.reps=10; s.done=true }); App.saveActive(); App.route(); }")
    p.wait_for_timeout(400); p.click('[data-a=finish]'); p.wait_for_timeout(900)
    # primero pregunta si actualizar la rutina
    if p.locator('#modal [data-q=no]').count(): p.click('#modal [data-q=no]'); p.wait_for_timeout(700)
    t = p.inner_text('#modal') if p.locator('#modal').count() else ''
    ok('pregunta por los que te has dejado', 'Te has dejado' in t, t.replace('\n', ' ')[:70])
    ok('solo ofrece el bíceps', t.count('Pasarlo a') == 1 and ids['biName'] in t)
    ok('no ofrece el tríceps: ningún día del plan lo entrena', ids['triName'] not in t)
    sel = p.evaluate("[...document.querySelectorAll('#modal select')].map(s=>s.options[s.selectedIndex].text)")
    ok('propone el Día C para el bíceps', sel[0] == 'Día C', sel)
    p.click('#modal [data-q=yes]'); p.wait_for_timeout(1200)
    pend = p.evaluate("App.db.pending")
    ok('queda un pendiente, el bíceps, para el Día C', len(pend) == 1 and pend[0]['exId'] == ids['bi'] and pend[0]['to'] == 'rC', [(x['to']) for x in pend])
    ok('la rutina original no se toca', p.evaluate("App.db.routines.find(r=>r.id==='rC').items.length") == 1)

    # --- aviso en la pantalla de rutinas ---
    p.goto(U + '/#/rutinas'); p.wait_for_timeout(900)
    t = p.inner_text('#view')
    ok('avisa en Rutinas', 'Ejercicios pendientes' in t and 'Día C' in t and ids['biName'] in t)

    # --- Día B (pierna): no debe salir el bíceps ---
    start('Día B', 1, 'rB')
    ok('en el Día B no aparece', p.evaluate("App.active.items.length") == 1 and ids['biName'] not in p.inner_text('#view'))

    # --- Día C: aparece al final, marcado ---
    start('Día C', 2, 'rC')
    ok('en el Día C sí aparece, el último', p.evaluate("App.active.items.length") == 2 and p.evaluate("App.active.items[1].exId") == ids['bi'])
    p.click('[data-a=fNext]'); p.wait_for_timeout(600)   # el entreno enseña un ejercicio cada vez
    ok('sale marcado como pendiente del Día A', 'pendiente de día a' in p.inner_text('#view').lower(), p.inner_text('#view')[:60].replace(chr(10), ' '))

    # se hace y se termina
    p.evaluate("() => { App.active.items.forEach(i => i.sets.forEach(s => { s.kg=30; s.reps=10; s.done=true })); App.saveActive(); App.route(); }")
    p.wait_for_timeout(400); p.click('[data-a=finish]'); p.wait_for_timeout(900)
    if p.locator('#modal [data-q=no]').count(): p.click('#modal [data-q=no]'); p.wait_for_timeout(900)
    ok('no vuelve a preguntar si no te has dejado nada', not p.locator('#modal').count())
    ok('el pendiente desaparece al hacerlo', p.evaluate("App.db.pending.length") == 0)
    ok('el bíceps queda en el historial del Día C', p.evaluate("App.db.workouts[App.db.workouts.length-1].items.length") == 2)

    # --- al volver a hacer el Día C, la rutina está como estaba ---
    start('Día C', 2, 'rC')
    ok('la rutina vuelve a ser la de siempre', p.evaluate("App.active.items.length") == 1)

    # --- el ajuste lo apaga ---
    p.goto(U + '/#/ajustes'); p.wait_for_timeout(900)
    ok('el ajuste está en Configuración', p.locator('[data-a=movePend]').count() == 1 and p.locator('[data-a=movePend]').is_checked())
    p.click('[data-a=movePend]'); p.wait_for_timeout(600)
    ok('se guarda apagado', p.evaluate("App.db.settings.movePend") is False)
    start('Día A', 0, 'rA')
    p.evaluate("() => { App.active.items[0].sets.forEach(s => { s.kg=40; s.reps=10; s.done=true }); App.saveActive(); App.route(); }")
    p.wait_for_timeout(400); p.click('[data-a=finish]'); p.wait_for_timeout(900)
    if p.locator('#modal [data-q=no]').count(): p.click('#modal [data-q=no]'); p.wait_for_timeout(900)
    ok('apagado, ya no pregunta', not p.locator('#modal').count())

    ok('sin errores de JavaScript', not errs, errs[:3])
    b.close()
