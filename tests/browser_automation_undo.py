from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
HTML=(ROOT/'Vastbound-Open-Me.html').read_text()
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 page=browser.new_page(viewport={'width':1280,'height':900})
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.evaluate('''() => {const store={};Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>store[k]??null,setItem:(k,v)=>store[k]=v}});window.__store=store;}''')
 page.set_content(HTML,wait_until='load');page.locator('.home-page').wait_for()
 page.locator('[data-page=studio].nav-link').click()
 form=page.locator('#automation-form')
 form.locator('[name=trigger]').select_option('added')
 form.locator('[name=action]').select_option('favorite')
 form.locator('button[type=submit]').click()
 page.locator('.rule-row [data-action=toggle-rule]').first.click()
 page.locator('.rule-row [aria-pressed=true]').wait_for()
 page.locator('.nav-link[data-page=library]').click();page.locator('[data-action=add]').first.click();page.locator('#media-form [name=title]').fill('A world only I can shape')
 page.locator('#media-form button[type=submit]').click();page.locator('#media-dialog').wait_for(state='hidden')
 page.locator('[data-page=studio].nav-link').click()
 journal=page.locator('.automation-journal .rule-row').first
 assert 'A world only I can shape' in journal.inner_text()
 assert journal.get_by_role('button',name='Undo automation').is_enabled()
 journal.get_by_role('button',name='Undo automation').click()
 page.get_by_text('Automatic change safely reversed.').wait_for()
 journal=page.locator('.automation-journal .rule-row').first
 assert journal.get_by_role('button',name='Undo automation').is_disabled()
 state=page.evaluate('JSON.parse(window.__store["vastbound-local-v1"])')
 assert state['items'][0]['favorite'] is False
 assert state['events'][-1]['revertedAutomation']
 page.set_viewport_size({'width':320,'height':780})
 assert page.evaluate('document.documentElement.scrollWidth')<=321,'automation history must not overflow a 320px phone'
 assert errors==[],errors
 print('PASS: browser audit trail shows trigger and safe undo once, preserves reversible event metadata without JS errors')
 browser.close()
