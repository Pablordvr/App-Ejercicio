from playwright.sync_api import sync_playwright
U='http://localhost:8790/'
def ctx(b,w,h):
    c=b.new_context(viewport={'width':w,'height':h},service_workers='block');p=c.new_page();e=[]
    p.on('pageerror',lambda x:e.append(str(x)));return p,e
def reg(p,n,em):
    p.wait_for_timeout(900);p.fill('input[name=name]',n);p.fill('input[name=email]',em);p.fill('input[name=pass]','secreto1');p.click('#authf button');p.wait_for_timeout(1500)
with sync_playwright() as pw:
    b=pw.chromium.launch()
    p1,e1=ctx(b,1300,850);p1.goto(U);reg(p1,'Pablo','p@t.com')
    # con el registro abierto no se enseña el link de usuario: lo cerramos para probar las invitaciones
    p1.evaluate("fetch('/api/admin/open',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+localStorage.getItem('entreno-token')},body:'{\"open\":0}'})"); p1.wait_for_timeout(500)
    p1.goto(U+'#/entrenadores');p1.wait_for_timeout(1000);link=p1.evaluate("document.querySelector('#view input[readonly]').value")
    p2,e2=ctx(b,390,844);p2.goto(link);reg(p2,'Ana','a@t.com')
    p1.reload();p1.wait_for_timeout(1000);p1.click('[data-a=assignU]');p1.wait_for_timeout(500);p1.click('#modal [data-x=pick]');p1.wait_for_timeout(900)
    p1.click('#view a.it');p1.wait_for_timeout(1000);p1.click('[data-a=newRoutine][data-for]');p1.wait_for_timeout(700)
    p1.click('[data-a=rAddEx]');p1.wait_for_timeout(500);p1.locator('#modal .it[data-id]').first.click();p1.wait_for_timeout(500)
    p1.fill('#suN','3');p1.fill('#suR','8-12');p1.fill('#suD','75');p1.fill('#suC','Baja en 3 segundos\nCodos pegados');p1.click('#modal [data-x=ok]');p1.wait_for_timeout(700)
    p1.screenshot(path='tests/c_editor.png',full_page=True)
    print('editor cue:',p1.evaluate("document.querySelector('textarea[data-r=cue]').value"))
    p1.wait_for_timeout(2000)
    p2.goto(U+'#/rutinas');p2.reload();p2.wait_for_timeout(1800)
    p2.locator('.rt .body[data-a=editR]').first.click();p2.wait_for_timeout(800);print('vista usuario:',p2.locator('#view').inner_text().replace('\n',' | ')[:300])
    p2.screenshot(path='tests/c_user_view.png')
    p2.click('[data-a=startR]');p2.wait_for_timeout(800)
    print('rest mostrado:',p2.evaluate("document.querySelector('[data-f=rest]').value"),'| cue:',p2.locator('.cue').first.inner_text().replace('\n',' / '))
    p2.fill('[data-f=rest]','2:30');p2.locator('[data-f=rest]').blur();p2.wait_for_timeout(300);print('tras 2:30 ->',p2.evaluate("document.querySelector('[data-f=rest]').value"))
    p2.fill('[data-f=rest]','600');p2.locator('[data-f=rest]').blur();p2.wait_for_timeout(200);p2.screenshot(path='tests/c_active.png')
    print('guardado s:',p2.evaluate('JSON.parse(localStorage.getItem("entreno-active")).items[0].rest'));p2.fill('[data-f=rest]','400');p2.locator('[data-f=rest]').blur();p2.wait_for_timeout(200);print('400 min clamp ->',p2.evaluate("document.querySelector('[data-f=rest]').value"));print('err',e1,e2)
