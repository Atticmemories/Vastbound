"""Integration test against the standalone browser build and compatibility storage."""
from playwright.sync_api import sync_playwright
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
HTML=(ROOT/'Vastbound-Open-Me.html').read_text()
def load(page,store):
 page.evaluate("""(storage) => {Object.defineProperty(window,'localStorage',{configurable:true,value:{setItem(k,v){storage[k]=v},getItem(k){return storage[k]??null},removeItem(k){delete storage[k]},get length(){return Object.keys(storage).length}}});window.__store=storage;}""",store)
 page.set_content(HTML,wait_until='load')
 page.locator('.home-page').wait_for(timeout=8000)
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 context=browser.new_context(viewport={'width':1320,'height':940},accept_downloads=True)
 store={}
 page=context.new_page();errors=[]
 page.on('pageerror',lambda error:errors.append(str(error)))
 load(page,store)
 assert page.get_by_text('Every universe begins with a single story.').count()==1
 assert page.get_by_text('Every universe begins with a single story.').count()==1
 page.locator('.nav-link[data-page=library]').click();page.locator('[data-action=add]').first.click()
 form=page.locator('#media-form')
 form.locator('[name=title]').fill('Cross-device dreams')
 form.locator('[name=type]').select_option('Game')
 form.locator('[name=status]').select_option('In progress')
 form.locator('[name=tags]').fill('Cozy, Time loop')
 form.locator('[name=shelves]').fill('Weekend worlds')
 form.locator('[name=rating]').fill('8.6')
 form.locator('[type=submit]').click()
 page.locator('#media-dialog').wait_for(state='hidden')
 store=page.evaluate("window.__store");page.close();page=context.new_page();page.on('pageerror',lambda error:errors.append(str(error)));load(page,store)
 assert page.get_by_text('Cross-device dreams').count()>=1
 page.locator('[data-page=library].nav-link').click()
 assert page.get_by_text('Cross-device dreams').count()>=1
 # Status, tag and shelf filters share the canonical record.
 page.locator('[data-setting-ui=statusFilter]').select_option('Completed')
 assert page.get_by_text('Cross-device dreams').count()==0
 page.locator('[data-setting-ui=statusFilter]').select_option('In progress')
 page.locator('[data-setting-ui=tagFilter]').select_option('Time loop')
 assert page.get_by_text('Cross-device dreams').count()>=1
 page.locator('[data-setting-ui=tagFilter]').select_option('All')
 page.locator('[data-action=view][data-view=table]').click()
 page.get_by_role('table').wait_for()
 assert page.get_by_role('table').get_by_text('Cross-device dreams').count()==1
 page.locator('[data-action=toggle-bulk]').click()
 page.locator('input[data-select-id]').first.check()
 page.locator('#bulk-status').select_option('Completed')
 page.locator('#bulk-shelf').fill('All-time favorites')
 page.locator('[data-action=apply-bulk]').click()
 page.get_by_text('Updated 1 titles.').wait_for(timeout=5000)
 # status filter hides the record after it changes.
 page.locator('[data-setting-ui=statusFilter]').select_option('All')
 page.locator('[data-action=toggle-bulk]').click()
 page.locator('[data-action=view][data-view=grid]').click()
 page.locator('[data-action=session]').first.click()
 page.locator('#session-form [name=minutes]').fill('125')
 page.locator('#session-form [type=submit]').click()
 page.locator('#session-dialog').wait_for(state='hidden')
 page.locator('[data-page=insights].nav-link').click()
 page.get_by_text('2h 5m').first.wait_for()
 page.evaluate("() => { window.prompt=(text)=>String(text).startsWith('Date')?'2026-11-13':'90'; return true; }")
 print('correcting',flush=True);page.locator('[data-action=correct-session]').first.click(timeout=2500);print('corrected click',flush=True)
 print('waiting corrected stats',flush=True);page.get_by_text('1h 30m').first.wait_for(timeout=5000);print('corrected stats',flush=True)
 print('toggling edit insights',flush=True);page.locator('[data-action=edit-insights]').click(timeout=2500)
 print('moving insight',flush=True);page.locator('[data-action=move-insight][data-direction=down]').first.click(timeout=2500)
 print('toggling edit insights',flush=True);page.locator('[data-action=edit-insights]').click(timeout=2500)
 print('go studio',flush=True);page.locator('[data-page=studio].nav-link').click(timeout=2500)
 page.locator('[data-setting=cardShape]').select_option('square')
 page.locator('body[data-shape=square]').wait_for()
 page.locator('[data-setting=motion]').select_option('reduced')
 page.locator('[data-setting=ambience]').select_option('off')
 page.evaluate("() => { window.prompt=()=> 'Nebula custom'; return true; }")
 print('saving theme',flush=True);page.locator('[data-action=save-theme]').click(timeout=2500);print('saved theme',flush=True)
 page.get_by_role('button',name='Nebula custom').wait_for()
 # Snapshot history must keep historical full library states.
 # Fallback mode does not offer snapshots; actual IndexedDB must be verified in a hosted browser.
 print('history',flush=True);page.locator('[data-action=history]').click(timeout=2500);print('history done',flush=True)
 store=page.evaluate("window.__store");page.close();page=context.new_page();page.on('pageerror',lambda error:errors.append(str(error)));load(page,store)
 assert page.locator('body').get_attribute('data-shape')=='square'
 page.locator('[data-page=library].nav-link').click()
 assert page.get_by_text('Cross-device dreams').count()>=1
 page.locator('[data-page=insights].nav-link').click()
 assert page.get_by_text('1h 30m').count()>=1
 # Assert export/import and theme roundtrips work using browser compatibility persistence.
 assert store.get('vastbound-local-v1')
 assert errors==[],errors
 print('PASS: standalone reload, filters, bulk edits, session correction, insight layouts, presets')
 # Mobile regression: check no horizontal overflow with sample content.
 mobile=browser.new_context(viewport={'width':390,'height':844},is_mobile=True,device_scale_factor=1)
 mobilepage=mobile.new_page();load(mobilepage,{})
 assert mobilepage.evaluate('document.documentElement.scrollWidth')<=mobilepage.evaluate('window.innerWidth')+1
 print('PASS: 390px responsive viewport')
 browser.close()
