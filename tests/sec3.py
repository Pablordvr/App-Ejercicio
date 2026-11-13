import json, urllib.request
from playwright.sync_api import sync_playwright
U='http://localhost:8791'
def api(p, body=None, tok=None, m=None, h=None):
    hd={'Content-Type':'application/json'}
    if tok: hd['Authorization']='Bearer '+tok
    if h: hd.update(h)
    r=urllib.request.Request(U+'/api'+p, data=json.dumps(body).encode() if body is not None else None, headers=hd, method=m or ('POST' if body is not None else 'GET'))
    try:
        with urllib.request.urlopen(r) as x: return x.status, json.loads(x.read())
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b'{}')
_,a=api('/register',{'email':'admin@t.com','name':'Admin','pass':'secreto1'}); at=a['token']
_,inv=api('/admin/invites',tok=at)
_,u=api('/register',{'email':'u@t.com','name':'U','pass':'secreto1','code':inv['user']}); ut=u['token']; uid=u['user']['id']
# rate limit: 10 fallos desde otras IPs (XFF distinto) no bloquean al admin
for i in range(10): api('/login',{'email':'x@x.com','pass':'bad'},h={'X-Forwarded-For':'1.1.1.%d'%i})
print('A login legítimo tras fallos ajenos:', api('/login',{'email':'admin@t.com','pass':'secreto1'},h={'X-Forwarded-For':'9.9.9.9'})[0])
for i in range(10): api('/login',{'email':'u@t.com','pass':'bad'},h={'X-Forwarded-For':'2.2.2.%d'%i})
print('B fuerza bruta a un email bloqueada:', api('/login',{'email':'u@t.com','pass':'secreto1'},h={'X-Forwarded-For':'3.3.3.3'})[0])
# cambio de contraseña cierra otras sesiones
_,t2=api('/login',{'email':'admin@t.com','pass':'secreto1'},h={'X-Forwarded-For':'8.8.8.8'})
api('/password',{'old':'secreto1','pass':'secreto2'},tok=at)
print('C otra sesión tras cambiar contraseña:', api('/me',tok=t2['token'])[0], '| la actual:', api('/me',tok=at)[0])
# cuerpo grande en registro
big={'email':'z@z.com','name':'Z','pass':'x'*50000}
try: print('D registro con 50 KB:', api('/register',big)[0])
except Exception as e: print('D registro con 50 KB: cortado', type(e).__name__)
# XSS usuario -> admin
api('/trainer/assign',{'userId':uid},tok=at)
pay='1"><img src=x onerror="window.__pwn=1">'
evil={'exercises':[],'routines':[{'id':'r"><img src=x onerror="window.__pwn=2">','name':'R','items':[]}],'measures':[{'type':'Peso','value':pay,'date':1}],
 'analyses':[{'id':'a','exId':'e','date':1,'reps':pay,'score':pay,'thumb':'x" onerror="window.__pwn=3','issues':[]}],
 'workouts':[{'id':'w','name':'W','start':1,'end':2,'items':[{'exId':'e','sets':[{'type':'N"><img src=x onerror="window.__pwn=4">','kg':pay,'reps':pay,'rpe':pay,'done':True}]}]}]}
api('/data',{'data':evil},tok=ut,m='PUT')
with sync_playwright() as pw:
    b=pw.chromium.launch(); c=b.new_context(service_workers='block'); p=c.new_page(); errs=[]
    p.on('pageerror',lambda e:errs.append(str(e)))
    p.goto(U+'/'); p.evaluate(f"localStorage.setItem('entreno-token','{at}')"); p.reload(); p.wait_for_timeout(1500)
    for tab in ['hist','meas','tec','rut']:
        p.goto(U+'/#/cliente/'+uid); p.wait_for_timeout(1500)
        p.click(f'[data-a=cTab][data-v={tab}]'); p.wait_for_timeout(1200)
    print('E XSS en vista del admin:', p.evaluate('window.__pwn||false'), '| errores JS:', errs[:3])
    r=p.goto(U+'/'); hd={k:v[:60] for k,v in r.headers.items() if k.lower() in ('content-security-policy','x-frame-options','x-content-type-options','referrer-policy')}; print('F cabeceras:', hd)
    # la propia app sigue funcionando con la CSP
    for h in ['#/','#/rutinas','#/ejercicios','#/perfil','#/entrenadores','#/tecnica']:
        p.goto(U+'/'+h); p.wait_for_timeout(700)
    imgs=p.evaluate("document.querySelectorAll('img').length")
    print('G navegación con CSP, errores JS:', errs[:3])
    b.close()
