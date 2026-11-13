import json, urllib.request
from playwright.sync_api import sync_playwright
U='http://localhost:8791'
def api(p, body=None, tok=None, m=None):
    hd={'Content-Type':'application/json','X-Forwarded-For':'7.7.7.7'}
    if tok: hd['Authorization']='Bearer '+tok
    r=urllib.request.Request(U+'/api'+p, data=json.dumps(body).encode() if body is not None else None, headers=hd, method=m or ('POST' if body is not None else 'GET'))
    with urllib.request.urlopen(r) as x: return json.loads(x.read())
at=api('/login',{'email':'admin@t.com','pass':'secreto2'})['token']; ut=api('/login',{'email':'u@t.com','pass':'secreto1'})['token']
uid=api('/me',tok=ut)['user']['id']
pay='5"><img src=x onerror="window.__pwn=9">'
d=api('/data',tok=at)['data'] or {}
d.setdefault('exercises',[]).append({'id':'ex1','name':'Press banca','muscle':'Pecho','equip':'Barra'})
d.setdefault('routines',[]).append({'id':'q"><img src=x onerror="window.__pwn=8">','name':'Mala','forUser':uid,'items':[{'exId':'ex1','rest':pay,'cue':pay,'sets':[{'type':pay,'kg':pay,'reps':pay}]}]})
api('/data',{'data':d},tok=at,m='PUT')
with sync_playwright() as pw:
    b=pw.chromium.launch()
    for bypass in (True, False):
        c=b.new_context(service_workers='block', bypass_csp=bypass); p=c.new_page(); errs=[]; csp=[]
        p.on('pageerror',lambda e:errs.append(str(e))); p.on('console',lambda m: csp.append(m.text) if 'Content Security' in m.text else None)
        p.goto(U+'/'); p.evaluate(f"localStorage.setItem('entreno-token','{at}')"); p.reload(); p.wait_for_timeout(1200)
        for tab in ['hist','meas','tec','rut']:
            p.goto(U+'/#/cliente/'+uid); p.wait_for_timeout(1200); p.click(f'[data-a=cTab][data-v={tab}]'); p.wait_for_timeout(800)
        r1=p.evaluate('window.__pwn||false')
        p.evaluate("localStorage.clear()"); p.evaluate(f"localStorage.setItem('entreno-token','{ut}')"); p.goto(U+'/#/rutinas'); p.reload(); p.wait_for_timeout(2500)
        p.goto(U+'/#/rutinas'); p.wait_for_timeout(1500)
        txt=p.locator('#view').inner_text()[:120].replace('\n',' | ')
        p.locator('[data-a=startR]').first.click(); p.wait_for_timeout(1500)
        r2=p.evaluate('window.__pwn||false')
        print(f'bypass_csp={bypass}: XSS entrenador={r1} usuario={r2} | {txt} | JS err: {errs[:2]} | CSP avisos: {len(csp)} {csp[:1]}')
        c.close()
    b.close()
