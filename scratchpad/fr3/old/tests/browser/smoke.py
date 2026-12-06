# Browser smoke test of dist/kontur.html: boot without page errors, demo project, key dialogs, regression of v21 fixes.
import asyncio, sys, os
from playwright.async_api import async_playwright
HTML = 'file://' + os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'dist/kontur.html')
OUT = os.path.abspath('tests/out'); os.makedirs(OUT, exist_ok=True)
async def main():
  async with async_playwright() as p:
    b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'])
    pg = await b.new_page(viewport={'width': 1500, 'height': 950}); errs = []
    pg.on('pageerror', lambda e: errs.append('PAGEERR ' + str(e)))
    await pg.route('**/*', lambda r: r.abort() if r.request.url.startswith('http') and 'cdn.jsdelivr' not in r.request.url else r.continue_())
    await pg.goto(HTML); await pg.wait_for_timeout(1200)
    await pg.evaluate("()=>localStorage.clear()"); await pg.reload(); await pg.wait_for_timeout(1500)
    K = 'window.__kontur'
    await pg.click('#bMenu'); await pg.wait_for_timeout(150); await pg.click('#mbmenu button:has-text("Пример: дом")'); await pg.wait_for_timeout(900)
    n = await pg.evaluate(f"()=>{K}.S.ents.length"); print('entities', n)
    await pg.screenshot(path=OUT + '/smoke-plan.png')
    # kitchen constructor (3D)
    kid = await pg.evaluate(f"()=>{K}.S.ents.find(e=>e.type==='kitchen').id")
    await pg.evaluate(f"id=>{K}.openObj({K}.byId(id))", kid); await pg.wait_for_timeout(300)
    await pg.evaluate("()=>document.querySelectorAll('#objdlg details').forEach(d=>d.open=true)")
    await pg.click('#objdlg [data-xa="kitopen"]'); await pg.wait_for_timeout(900)
    await pg.screenshot(path=OUT + '/smoke-kitchen.png')
    await pg.click('#kitdlg [data-kdm="2d"]'); await pg.wait_for_timeout(300)
    await pg.click('#kitdlg [data-kdm="dw"]'); await pg.wait_for_timeout(800)
    print('drawing sheets', await pg.evaluate("()=>document.querySelectorAll('#fdList [data-fdi]').length"))
    await pg.screenshot(path=OUT + '/smoke-drawings.png')
    await pg.click('#fdClose'); await pg.click('#kdClose'); await pg.keyboard.press('Escape')
    # MIRROR command is the CAD mirror again; the mirror object has its own command
    print('mirror cmd', await pg.evaluate(f"()=>{K}.CMDS.mirror.t+' / '+{K}.CMDS.mirrorobj.t"))
    # GKL sheet count uses its own packer again
    print('gkl sheets', await pg.evaluate(f"()=>{K}.packSheets([{{w:1200,h:2500}},{{w:600,h:2500}},{{w:600,h:2500}}],2500)"))
    print('\n'.join(errs) or 'no page errors'); await b.close()
    sys.exit(1 if errs else 0)
asyncio.run(main())
