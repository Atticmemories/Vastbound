"""UI: saved dynamic views, precise search, duplicate review, bulk across pages, mobile."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import json
ROOT=Path(__file__).resolve().parents[1]
HTML=(ROOT/'Vastbound-Open-Me.html').read_text()
stamp='2026-01-01T00:00:00.000Z'
items=[{'id':f'm-{i}', 'title':f'Archive Book {i:03d}', 'type':'Book', 'status':'Planning', 'genre':'Fantasy', 'rating':None,'tags':'Winter, Reading', 'shelves':'Reading Room','addedAt':stamp,'updatedAt':stamp} for i in range(110)]
items.extend([{'id':'mv1','title':'Amélie','type':'Movie','status':'Completed','genre':'Romance','rating':9,'addedAt':stamp,'updatedAt':stamp},
 {'id':'mv2','title':'Amelie','type':'Movie','status':'Planning','genre':'Romance','addedAt':stamp,'updatedAt':stamp},
 {'id':'mv3','title':'Jailer 2','type':'Movie','status':'Planning','genre':'Action','addedAt':stamp,'updatedAt':stamp}])
state={'version':1,'items':items,'events':[],'settings':{}}
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 ctx=browser.new_context(viewport={'width':1260,'height':840},accept_downloads=True)
 page=ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 def load(page, state_obj):
  page.evaluate("""(s)=>{const storage={'vastbound-local-v1':JSON.stringify(s)};Object.defineProperty(window,'localStorage',{configurable:true,value:{setItem(k,v){storage[k]=v},getItem(k){return storage[k]??null},removeItem(k){delete storage[k]}}});window.__store=storage;}""",state_obj)
  page.set_content(HTML);page.locator('.home-page').wait_for(timeout=10000)
 load(page,state)
 page.locator('[data-page=library].nav-link').click()
 assert page.locator('.media-card').count()==48
 # Field query and quoted phrase
 page.locator('#lens-query').fill('"Jailer 2"');page.locator('#lens-search-form button[type=submit]').click()
 assert page.locator('.media-card').count()==1
 assert page.locator('.media-card .media-title').inner_text()=='Jailer 2'
 page.locator('[data-action=lens-clear]').click()
 assert page.locator('.media-card').count()==48
 page.locator('[data-action=lens-example][data-query="genre:fantasy is:unfinished"]').click()
 assert page.locator('.media-card').count()==48
 assert page.get_by_text('110 / 113').count()==1
 # Save and load living lens
 page.once('dialog',lambda d:d.accept('Unread fantasy'))
 page.locator('[data-action=lens-save]').click()
 page.locator('[data-action=lens-load]').wait_for(timeout=5000)
 page.locator('[data-action=lens-clear]').click()
 page.locator('[data-action=lens-load]').click()
 assert page.locator('#lens-query').input_value()=='genre:fantasy is:unfinished'
 assert page.get_by_text('110 / 113').count()==1
 # Selecting all filtered in page-limited DOM
 page.locator('[data-action=toggle-bulk]').click()
 page.locator('[data-action=select-filtered]').click()
 assert page.get_by_text('110 selected').count()==1
 page.locator('[data-action=clear-selection]').click()
 # Non-destructive duplicate inspector with accent folding
 page.locator('[data-action=lens-clear]').click()
 page.locator('[data-action=lens-duplicates]').click()
 assert page.get_by_text('2 / 113').count()==1
 assert page.locator('.media-card').count()==2
 page.locator('[data-action=lens-duplicates]').click()
 assert page.get_by_text('113 / 113').count()==1
 # Stored query survives reload
 persisted=json.loads(page.evaluate('window.__store["vastbound-local-v1"]'))
 page.close();page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)));load(page,persisted)
 page.locator('[data-page=library].nav-link').click()
 assert page.locator('[data-action=lens-load]').count()==1
 page.locator('[data-action=lens-load]').click()
 assert page.locator('.media-card').count()==48
 # Narrow viewport, responsive controls
 page.set_viewport_size({'width':320,'height':760});page.locator('[data-page=library].nav-link').click()
 page.screenshot(path=str(ROOT/'screenshot-library-lens-320.png'),full_page=True)
 width=page.evaluate('document.documentElement.scrollWidth'); viewport=page.evaluate('window.innerWidth')
 assert width<=viewport+1,(width,viewport)
 assert errors==[],errors
 print('PASS: Library Lens browser workflow, phrase filtering, living views, 110-title bulk, safe duplicate suggestions, persisted views, 320px no overflow')
 browser.close()
