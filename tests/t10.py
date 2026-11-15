from playwright.sync_api import sync_playwright
import json, time
U='http://localhost:8790/'
def ctx(b, w, h): 
    c=b.new_context(viewport={'width':w,'height':h}, service_workers='block'); p=c.new_page(); errs=[]
    p.on('pageerror',lambda e:errs.append(str(e))); p.on('dialog',lambda d:(errs.append('DIALOG '+d.message),d.accept()))
    return c,p,errs
def txt(p): return p.locator('#view').inner_text().replace('\n',' | ')[:400]
def ok(p): 
    p.wait_for_timeout(400)
    b=p.locator('#modal [data-ok], #modal button.btn-p, #modal .btn-p'); 
    b.first.click()
with sync_playwright() as pw:
    b=pw.chromium.launch()
    # 1. Pablo con datos locales previos
    c1,p1,e1=ctx(b,1300,850)
    p1.goto(U); p1.wait_for_timeout(800)
    p1.evaluate("""()=>{const d=JSON.parse(localStorage.getItem('entreno-db'));d.workouts.push({id:'w1',name:'Torso A',start:Date.now()-86400000,end:Date.now()-86400000+3600000,items:[{exId:d.exercises[0].id,sets:[{type:'N',kg:60,reps:8,done:true}]}]});localStorage.setItem('entreno-db',JSON.stringify(d))}""")
    p1.reload(); p1.wait_for_timeout(1000)
    print('1 auth:', txt(p1)[:120])
    p1.fill('input[name=name]','Pablo'); p1.fill('input[name=email]','pablo@test.com'); p1.fill('input[name=pass]','secreto1'); p1.click('#authf button'); p1.wait_for_timeout(1500)
    print('1 tras registro:', p1.evaluate('location.hash'), '| side:', p1.locator('#side').inner_text().replace('\n',' '))
    # con el registro abierto no se enseña el link de usuario: lo cerramos para probar las invitaciones
    p1.evaluate("fetch('/api/admin/open',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+localStorage.getItem('entreno-token')},body:'{\"open\":0}'})"); p1.wait_for_timeout(500)
    p1.goto(U+'#/entrenadores'); p1.wait_for_timeout(1200)
    links=p1.evaluate("[...document.querySelectorAll('#view input[readonly]')].map(i=>i.value).filter(v=>v.includes('code='))")
    print('2 links:', links); p1.screenshot(path='tests/a_entrenadores.png')
    # 3. Ana usuario en móvil
    c2,p2,e2=ctx(b,390,844)
    p2.goto(links[0]); p2.wait_for_timeout(1000)
    print('3 ana registro:', txt(p2)[:120])
    p2.fill('input[name=name]','Ana'); p2.fill('input[name=email]','ana@test.com'); p2.fill('input[name=pass]','secreto1'); p2.click('#authf button'); p2.wait_for_timeout(1500)
    print('3 ana nav:', p2.locator('#nav').inner_text().replace('\n',' '))
    # 4. Pablo asigna y copia rutina
    p1.reload(); p1.wait_for_timeout(1200)
    p1.click('[data-a=assignU]'); p1.wait_for_timeout(600); p1.click('#modal [data-x=pick]'); p1.wait_for_timeout(1000)
    p1.click('#view a.it'); p1.wait_for_timeout(1200)
    print('4 cliente:', txt(p1)[:200])
    p1.click('[data-a=copyR]'); p1.wait_for_timeout(500); p1.click('#modal [data-x=pick]'); p1.wait_for_timeout(800)
    print('4 editor:', p1.evaluate('location.hash'), p1.locator('#title').inner_text())
    p1.wait_for_timeout(2000)
    p1.goto(U+'#/rutinas'); p1.wait_for_timeout(800); print('4 rutinas pablo (no debe salir copia):', txt(p1)[:160])
    # 5. Ana ve la rutina del entrenador
    p2.goto(U+'#/rutinas'); p2.reload(); p2.wait_for_timeout(1800)
    print('5 ana rutinas:', txt(p2)[:400]); p2.screenshot(path='tests/a_ana_rutinas.png')
    st=p2.locator('.card:has(.tag) [data-a=startR]')
    print('5 boton empezar remota:', st.count()); st.first.click(); p2.wait_for_timeout(800); print('5 entreno:', p2.evaluate('location.hash'), txt(p2)[:120])
    # Ana añade medida via App para que haya datos
    p2.evaluate("()=>{App.db.measures.push({id:'m1',type:'Peso corporal',value:61.5,date:Date.now()});App.save()}"); p2.wait_for_timeout(2500)
    # 6. Pablo ve datos de Ana
    p1.goto(U+'#/entrenadores'); p1.wait_for_timeout(1000); p1.click('#view a.it'); p1.wait_for_timeout(1200)
    p1.click('[data-a=cTab][data-v=meas]'); p1.wait_for_timeout(1200); print('6 medidas ana:', txt(p1)[-160:])
    p1.screenshot(path='tests/a_cliente.png', full_page=True)
    # 7. Pablo en otro dispositivo
    c3,p3,e3=ctx(b,390,844); p3.goto(U); p3.wait_for_timeout(1000)
    p3.fill('input[name=email]','pablo@test.com'); p3.fill('input[name=pass]','secreto1'); p3.click('#authf button'); p3.wait_for_timeout(1800)
    print('7 pablo otro disp workouts:', p3.evaluate('App.db.workouts.length'), '| nav:', p3.locator('#nav').inner_text().replace('\n',' '))
    # 8. Entrenador invitado
    c4,p4,e4=ctx(b,1300,850); p4.goto(links[1]); p4.wait_for_timeout(1000); print('8 trainer reg:', txt(p4)[:100])
    p4.fill('input[name=name]','Luis'); p4.fill('input[name=email]','luis@test.com'); p4.fill('input[name=pass]','secreto1'); p4.click('#authf button'); p4.wait_for_timeout(1500)
    print('8 luis side:', p4.locator('#side').inner_text().replace('\n',' '))
    p4.goto(U+'#/entrenadores'); p4.wait_for_timeout(1000); print('8 luis entrenadores (sin invitaciones):', txt(p4)[:200])
    # 9. logout Ana
    p2.goto(U+'#/ajustes'); p2.wait_for_timeout(800); p2.click('[data-a=logout]'); p2.wait_for_timeout(500); p2.locator('#modal .btn-p').first.click(); p2.wait_for_timeout(1000); print('9 tras logout:', txt(p2)[:60])
    print('errores', e1,e2,e3,e4)
