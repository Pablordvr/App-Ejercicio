# Un solo link: desde la pantalla de entrar se puede crear cuenta (puerto 8790, base vacía)
import json, urllib.request, urllib.error
from playwright.sync_api import sync_playwright
U = 'http://localhost:8790'
ok = lambda n, c, e='': print(('OK  ' if c else 'FALLO ') + n, e)
def api(p, b=None, tok=None):
    h = {'Content-Type': 'application/json'}
    if tok: h['Authorization'] = 'Bearer ' + tok
    r = urllib.request.Request(U + '/api' + p, data=json.dumps(b).encode() if b is not None else None, headers=h,
                               method='POST' if b is not None else 'GET')
    try:
        with urllib.request.urlopen(r) as x: return x.status, json.loads(x.read())
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read())

with sync_playwright() as pw:
    b = pw.chromium.launch(); errs = []
    def page(w=390):
        c = b.new_context(viewport={'width': w, 'height': 780}, is_mobile=w < 700, has_touch=w < 700, service_workers='block')
        p = c.new_page(); p.on('pageerror', lambda e: errs.append(str(e))); return p
    # --- primera cuenta: administrador ---
    p = page(); p.goto(U); p.wait_for_timeout(900)
    ok('la primera cuenta es la de administrador', 'administrador' in p.inner_text('#view'))
    p.fill('input[name=name]', 'Pablo'); p.fill('input[name=email]', 'pablo@t.com'); p.fill('input[name=pass]', 'secreto1')
    p.click('#authf button'); p.wait_for_timeout(1800)
    ok('entra tras registrarse', p.locator('#nav').count() == 1)

    # --- un amigo abre el MISMO link y crea cuenta sin invitación ---
    q = page(); q.goto(U); q.wait_for_timeout(1000)
    t = q.inner_text('#view')
    ok('sale la pantalla de entrar', 'Iniciar sesión' in t and '¿No tienes cuenta?' in t, t.replace('\n', ' ')[:70])
    ok('con el mismo link puede crear cuenta', q.locator('[data-a=authReg]').count() == 1)
    q.click('[data-a=authReg]'); q.wait_for_timeout(600)
    ok('cambia a crear cuenta', 'Crear cuenta' in q.inner_text('#view') and q.locator('input[name=name]').count() == 1)
    q.click('[data-a=authLogin]'); q.wait_for_timeout(500)
    ok('y se puede volver a entrar', q.locator('input[name=name]').count() == 0)
    q.click('[data-a=authReg]'); q.wait_for_timeout(500)
    q.fill('input[name=name]', 'Ana'); q.fill('input[name=email]', 'ana@t.com'); q.fill('input[name=pass]', 'secreto1')
    q.click('#authf button'); q.wait_for_timeout(2000)
    ok('el amigo entra con el link de la app', q.locator('#nav').count() == 1, q.inner_text('#view')[:60].replace('\n', ' '))
    ok('la url queda limpia', '/registro' not in q.evaluate('location.hash'), q.evaluate('location.hash'))
    ok('entra como usuario, no como entrenador', q.evaluate("JSON.parse(localStorage.getItem('entreno-user')).role") == 'user')

    # --- el administrador ve el link único y puede cerrar el registro ---
    w = page(1300); w.goto(U); w.wait_for_timeout(800)
    w.fill('input[name=email]', 'pablo@t.com'); w.fill('input[name=pass]', 'secreto1'); w.click('#authf button'); w.wait_for_timeout(1800)
    w.goto(U + '/#/entrenadores'); w.wait_for_timeout(1500)
    t = w.inner_text('#view')
    ok('el admin ve el link de la app', 'Link de la app' in t and 'Link para entrenadores' in t, t.replace('\n', ' ')[:0])
    ok('interruptor de registro abierto, marcado', w.locator('[data-a=openReg]').is_checked())
    w.click('[data-a=openReg]'); w.wait_for_timeout(1500)
    ok('al cerrarlo deja de salir el link de la app', 'Link de la app' not in w.inner_text('#view') and 'Link para usuarios' in w.inner_text('#view'))
    ok('el servidor lo da por cerrado', api('/status')[1]['open'] is False)

    # --- con el registro cerrado ya no se puede crear cuenta desde el link ---
    r = page(); r.goto(U); r.wait_for_timeout(1000)
    ok('sin registro abierto pide invitación', 'link de invitación' in r.inner_text('#view') and r.locator('[data-a=authReg]').count() == 0)

    # --- el link de invitación de siempre sigue funcionando ---
    inv = api('/admin/invites', tok=api('/login', {'email': 'pablo@t.com', 'pass': 'secreto1'})[1]['token'])[1]
    r.goto(U + '/#/registro?code=' + inv['user']); r.wait_for_timeout(1200)
    ok('el link de invitación sigue valiendo', 'Te han invitado' in r.inner_text('#view'))

    ok('sin errores de JavaScript', not errs, errs[:3])
    b.close()
