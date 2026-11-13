from playwright.sync_api import sync_playwright
U='http://localhost:8790/'
T=lambda p,sel='#view': p.locator(sel).inner_text().replace('\n',' | ')
with sync_playwright() as pw:
    b=pw.chromium.launch(); c=b.new_context(viewport={'width':390,'height':844},service_workers='block'); p=c.new_page(); errs=[]
    p.on('pageerror',lambda x:errs.append(str(x)))
    p.goto(U); p.wait_for_timeout(900); p.fill('input[name=name]','Pablo'); p.fill('input[name=email]','p@t.com'); p.fill('input[name=pass]','secreto1'); p.click('#authf button'); p.wait_for_timeout(1500)
    def run(kg, finish=True, extra=None):
        p.goto(U+'#/rutinas'); p.wait_for_timeout(800); p.locator('[data-a=startR]').first.click(); p.wait_for_timeout(900)
        n=p.locator('tr:has([data-a=done][data-ei="0"])').count()
        for si in range(n):
            p.fill(f'[data-f=kg][data-ei="0"][data-si="{si}"]',str(kg)); p.fill(f'[data-f=reps][data-ei="0"][data-si="{si}"]','8'); p.fill(f'[data-f=rir][data-ei="0"][data-si="{si}"]','2')
            p.click(f'[data-a=done][data-ei="0"][data-si="{si}"]'); p.wait_for_timeout(150)
        if extra: extra()
        if finish:
            p.click('[data-a=finish]'); p.wait_for_timeout(500)
            if p.locator('#modal [data-q=no]').count(): p.click('#modal [data-q=no]')
            p.wait_for_timeout(900)
    def checks():
        print('cabecera:', T(p,'table.sets tr >> nth=0'))
        print('anterior s0:', p.locator('td.prev[data-ei="0"]').first.inner_text(), '| evol:', p.locator('#evol0').inner_text())
        p.goto(U+'#/perfil'); p.wait_for_timeout(700); print('barra flotante visible:', p.locator('#wbar').is_visible(), '|', T(p,'#wbar')); p.screenshot(path='tests/b1_wbar.png')
        p.click('#wbar'); p.wait_for_timeout(700); print('vuelve a:', p.evaluate('location.hash'), '| barra oculta:', not p.locator('#wbar').is_visible())
        p.click('[data-a=stype][data-ei="0"][data-si="0"]'); p.wait_for_timeout(300); print('tipos:', T(p,'#modal')); p.click('#modal [data-x=R]'); p.wait_for_timeout(400)
        print('etiqueta serie 0:', p.locator('[data-a=stype][data-ei="0"][data-si="0"]').inner_text())
        p.click('[data-a=exMenu][data-ei="0"]'); p.wait_for_timeout(300); p.click('#modal [data-x=plates]'); p.wait_for_timeout(300); print('discos:', T(p,'#cr'))
        p.fill('#cw','102.5'); p.wait_for_timeout(200); print('discos 102,5:', T(p,'#cr')); p.click('#modal [data-x=c]')
        p.click('[data-a=exMenu][data-ei="0"]'); p.wait_for_timeout(300); p.click('#modal [data-x=warm]'); p.wait_for_timeout(300); print('calentamiento:', T(p,'#cr')); p.screenshot(path='tests/b1_warm.png'); p.click('#modal [data-x=c]')
    run(80)
    print('1er resumen:', T(p)[:220])
    run(82.5, extra=checks)
    print('2º resumen:', T(p)[:600]); p.screenshot(path='tests/b1_summary.png', full_page=True)
    print('activo tras terminar:', p.evaluate("localStorage.getItem('entreno-active')"), '| barra:', p.locator('#wbar').is_visible())
    wid=p.evaluate('location.hash')
    p.goto(U+'#/ajustes'); p.wait_for_timeout(700); p.select_option('select[data-a=setUnit]','lb'); p.wait_for_timeout(700)
    p.goto(U+wid); p.wait_for_timeout(700); print('en lb:', T(p)[:260])
    p.goto(U+'#/rutinas'); p.wait_for_timeout(700); p.locator('[data-a=startR]').first.click(); p.wait_for_timeout(900)
    print('activo lb cabecera:', T(p,'table.sets tr >> nth=0'), '| anterior:', p.locator('td.prev[data-ei="0"]').first.inner_text())
    p.fill('[data-f=kg][data-ei="0"][data-si="0"]','225'); p.wait_for_timeout(200); print('225 lb guardado como kg:', p.evaluate('JSON.parse(localStorage.getItem("entreno-active")).items[0].sets[0].kg'))
    p.click('[data-a=exMenu][data-ei="0"]'); p.wait_for_timeout(300); p.click('#modal [data-x=plates]'); p.wait_for_timeout(300); p.fill('#cw','225'); p.wait_for_timeout(200); print('discos 225 lb:', T(p,'#cr')); p.click('#modal [data-x=c]')
    p.goto(U+'#/perfil'); p.wait_for_timeout(500); p.screenshot(path='tests/b1_perfil_lb.png')
    print('errores:', errs)
    b.close()
