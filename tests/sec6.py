# Dos cuentas en el mismo dispositivo: al cerrar sesión no queda nada de la anterior en memoria (puerto 8791, base vacía)
import json, urllib.request
from playwright.sync_api import sync_playwright
U = 'http://localhost:8791'
def api(p, body=None, tok=None, ip=None):
    h = {'Content-Type': 'application/json'}
    if tok: h['Authorization'] = 'Bearer ' + tok
    if ip: h['X-Forwarded-For'] = ip
    r = urllib.request.Request(U + '/api' + p, data=json.dumps(body).encode() if body is not None else None, headers=h, method='POST' if body is not None else 'GET')
    with urllib.request.urlopen(r) as x: return json.loads(x.read())
ok = lambda name, cond, extra='': print(('OK  ' if cond else 'FALLO ') + name, extra)
a = api('/register', {'email': 'a@t.com', 'name': 'Entrenador', 'pass': 'secreto1'}); at = a['token']
inv = api('/admin/invites', tok=at)
b = api('/register', {'email': 'b@t.com', 'name': 'Bea', 'pass': 'secreto1', 'code': inv['user']}, ip='1.1.1.1')
api('/register', {'email': 'c@t.com', 'name': 'Carlos', 'pass': 'secreto1', 'code': inv['user']}, ip='1.1.1.2')
api('/trainer/assign', {'userId': b['user']['id']}, tok=at)
api('/events', {'to': b['user']['id'], 'kind': 'note', 'body': {'text': 'Mensaje privado para Bea'}}, tok=at)
with sync_playwright() as pw:
    br = pw.chromium.launch(); c = br.new_context(service_workers='block'); p = c.new_page(); errs = []
    p.on('pageerror', lambda e: errs.append(str(e)))
    p.add_init_script("window.__iv=0;const si=window.setInterval;window.setInterval=(f,t,...r)=>{if(t===60000)window.__iv++;return si(f,t,...r)}")
    def login(em):
        p.wait_for_selector('input[name=email]'); p.fill('input[name=email]', em); p.fill('input[name=pass]', 'secreto1'); p.click('#authf button'); p.wait_for_timeout(1500)
    p.goto(U); login('b@t.com')
    ok('Bea ve su aviso', p.evaluate('App.Seguimiento.EV.list.length') == 1 and p.inner_text('#bell').strip() == '1')
    p.goto(U + '#/plan'); p.wait_for_timeout(500); p.click('[data-a=planGen]'); p.wait_for_timeout(500)
    ok('Bea genera un plan', 'Guardar plan' in p.inner_text('#view'))
    p.goto(U + '#/ajustes'); p.wait_for_timeout(500); p.click('[data-a=logout]'); p.click('[data-q=yes]'); p.wait_for_selector('input[name=email]')
    ok('al salir no quedan avisos en memoria', p.evaluate('App.Seguimiento.EV.list.length') == 0 and not p.is_visible('#bell'))
    login('c@t.com')
    ok('Carlos no ve avisos de Bea', p.evaluate('App.Seguimiento.EV.list.length') == 0 and 'Mensaje privado' not in p.inner_text('body'))
    p.goto(U + '#/plan'); p.wait_for_timeout(600)
    ok('Carlos no ve el plan de Bea', 'Guardar plan' not in p.inner_text('#view'))
    ok('un solo temporizador de avisos tras dos entradas', p.evaluate('window.__iv') == 1, p.evaluate('window.__iv'))
    ok('sin errores JS', not errs, errs[:2])
    br.close()
