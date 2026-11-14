# Robustez y límites del servidor (puerto 8791, base de datos vacía)
import json, urllib.request, urllib.error, http.client
H, P = 'localhost', 8791
def raw(method, path, body=None, headers=None):
    c = http.client.HTTPConnection(H, P, timeout=10); c.request(method, path, body=body, headers=headers or {}); r = c.getresponse(); d = r.read(); c.close(); return r.status, d, dict(r.getheaders())
def api(path, body=None, tok=None, method=None, ip=None):
    h = {'Content-Type': 'application/json'}
    if tok: h['Authorization'] = 'Bearer ' + tok
    if ip: h['X-Forwarded-For'] = ip
    s, d, _ = raw(method or ('POST' if body is not None else 'GET'), '/api' + path, json.dumps(body) if body is not None else None, h)
    try: return s, json.loads(d)
    except Exception: return s, {}
ok = lambda name, cond, extra='': print(('OK  ' if cond else 'FALLO ') + name, extra)

# 1. URLs raras no tumban el servidor
for path in ['//', '//x', '/%', '/%E0%A4%A', '/..%2f..%2fetc/passwd', '/%00']:
    s, _, _ = raw('GET', path); ok('URL rara ' + path, s in (200, 400, 403, 404), s)
ok('sigue vivo', api('/status')[0] == 200)
# 2. Estáticos: 404 para archivos que no existen, rutas de la app sí, solo GET/HEAD, cabeceras
ok('404 archivo inexistente', raw('GET', '/noexiste.js')[0] == 404)
s, d, h = raw('GET', '/cualquier/ruta'); ok('ruta de app -> index', s == 200 and b'<html' in d.lower())
ok('CSP solo MediaPipe', "cdn.jsdelivr.net/npm/@mediapipe/ " in h.get('Content-Security-Policy', '') and "script-src 'self' https://cdn.jsdelivr.net " not in h.get('Content-Security-Policy', ''))
ok('cabeceras', h.get('X-Content-Type-Options') == 'nosniff' and h.get('X-Frame-Options') == 'DENY' and 'camera=()' in h.get('Permissions-Policy', ''))
ok('POST a estático 405', raw('POST', '/index.html')[0] == 405)
s, d, _ = raw('HEAD', '/app.js'); ok('HEAD sin cuerpo', s == 200 and d == b'')
# 3. Cuerpos no válidos
ok('JSON roto 400', raw('POST', '/api/login', '{mal', {'Content-Type': 'application/json'})[0] == 400)
ok('JSON null no rompe', raw('POST', '/api/login', 'null', {'Content-Type': 'application/json'})[0] == 401)
try: big = raw('POST', '/api/login', json.dumps({'email': 'a@a.com', 'pass': 'x' * 50000}), {'Content-Type': 'application/json'})[0]
except Exception: big = 'cortado'
ok('cuerpo grande rechazado', big in (413, 'cortado'), big)
# 4. Contraseña mínima de 8
ok('contraseña corta rechazada', api('/register', {'email': 'admin@t.com', 'name': 'Admin', 'pass': '1234567'})[0] == 400)
s, a = api('/register', {'email': 'admin@t.com', 'name': 'Admin', 'pass': 'secreto1'}); at = a['token']; ok('registro admin', s == 200)
ok('cambio a contraseña corta rechazado', api('/password', {'old': 'secreto1', 'pass': 'corta'}, tok=at)[0] == 400)
# 5. Límite al probar la contraseña actual
codes = [api('/password', {'old': 'mala', 'pass': 'nuevaclave1'}, tok=at)[0] for _ in range(12)]
ok('límite en cambio de contraseña', codes[-1] == 429, codes)
# 6. Límite de registros y de códigos de invitación por IP
inv = api('/admin/invites', tok=at)[1]
codes = [api('/register', {'email': 'u%d@t.com' % i, 'name': 'U', 'pass': 'secreto1', 'code': inv['user']}, ip='5.5.5.5')[0] for i in range(12)]
ok('límite de registros por IP', codes[:10] == [200] * 10 and codes[-1] == 429, codes)
codes = [api('/invite-info?code=malo%d' % i, ip='6.6.6.6')[0] for i in range(12)]
ok('límite de códigos de invitación', codes[0] == 404 and codes[-1] == 429, codes)
ok('otra IP no afectada', api('/invite-info?code=' + inv['user'], ip='7.7.7.7')[0] == 200)
# 7. __proto__ en datos compartidos no llega al entrenador
s, u = api('/login', {'email': 'u0@t.com', 'pass': 'secreto1'}, ip='8.8.8.8'); ut = u['token']; uid = u['user']['id']
raw('PUT', '/api/data', '{"data":{"workouts":[],"settings":{},"__proto__":{"x":1},"measures":[{"__proto__":{"y":2},"value":"<b>70"}]}}', {'Content-Type': 'application/json', 'Authorization': 'Bearer ' + ut})
api('/trainer/assign', {'userId': uid}, tok=at)
s, c = api('/trainer/clients/' + uid, tok=at); txt = json.dumps(c)
ok('sin __proto__ y números limpios', s == 200 and '__proto__' not in txt and '<b>' not in txt, txt[:160])
# 8. Sesión: token falso y cierre de sesión
ok('token falso 401', api('/me', tok='x' * 32)[0] == 401)
api('/logout', {}, tok=ut); ok('token tras cerrar sesión 401', api('/me', tok=ut)[0] == 401)
