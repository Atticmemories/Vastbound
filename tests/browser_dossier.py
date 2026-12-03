from pathlib import Path
from playwright.sync_api import sync_playwright
import json
ROOT=Path(__file__).resolve().parents[1]
HTML=(ROOT/'Vastbound-Open-Me.html').read_text()
now='2026-11-01T00:00:00.000Z'
state={'version':1,'items':[{'id':'tv-1','title':'Show One','type':'TV','status':'In progress','genre':'Drama','rating':8.5,'progress':0,'progressCurrent':0,'progressTotal':4,'progressUnit':'episodes','favorite':False,'tags':'Comfort','shelves':'Weekend','note':'Private note','addedAt':now,'updatedAt':now,'source':{'provider':'tvmaze','id':'1','poster':'https://static.tvmaze.com/uploads/images/medium_portrait/1/2.jpg','creator':'Studio Example','year':2023}}], 'events':[],'settings':{}}
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 page=browser.new_page(viewport={'width':1280,'height':800});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.evaluate("""(state)=>{let db={'vastbound-local-v1':JSON.stringify(state)};window.__db=db;Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>db[k]??null,setItem:(k,v)=>db[k]=v,removeItem:k=>delete db[k]}})}""",state)
 page.set_content(HTML)
 page.locator('[data-page=library].nav-link').click()
 assert page.locator('.media-card img.saved-cover-art').count()==1
 page.locator('.media-card [data-action=dossier]').first.click()
 assert page.locator('#dossier-dialog').is_visible()
 assert page.locator('.stage-title h2').inner_text()=='Show One'
 assert 'Your note is available' in page.locator('#dossier-dialog').inner_text()
 page.locator('[data-action=dossier-tab][data-tab=units]').click()
 assert page.locator('.dossier-unit-row').count()==4
 page.locator('.dossier-unit-toggle').nth(1).click()
 page.wait_for_timeout(180)
 stored=json.loads(page.evaluate('window.__db["vastbound-local-v1"]'))
 item=stored['items'][0]
 assert item['progressCurrent']==1,(item['progressCurrent'],item['dossier']['units'])
 assert item['progress']==25
 page.locator('[data-action=dossier-tab][data-tab=personalize]').click()
 def edit_field(field,value):
  for n in range(10):
   if page.locator(f'#dossier-form [name={field}]').count():break
   page.locator('[data-action=dossier-subpage][data-direction="1"]').click()
  else:raise AssertionError(f'metadata field {field} not found')
  page.locator(f'#dossier-form [name={field}]').fill(value)
  page.locator('#dossier-form button[type=submit]').click()
  page.wait_for_timeout(130)
 edit_field('cast','A Person, Another Person')
 edit_field('bannerUrl','https://image.tmdb.org/t/p/w1280/sample.jpg')
 edit_field('synopsis','A personal synopsis of this show.')
 page.wait_for_timeout(180)
 assert page.locator('#dossier-dialog .stage-backdrop img').count()==1
 page.locator('[data-action=dossier-tab][data-tab=story]').click()
 assert 'A personal synopsis' in page.locator('#dossier-dialog').inner_text()
 page.locator('[data-action=dossier-close]').click()
 page.locator('.media-card [data-action=dossier]').first.click()
 assert 'A personal synopsis' in page.locator('#dossier-dialog').inner_text()
 page.screenshot(path=str(ROOT/'dossier-1280.png'),full_page=False)
 page.set_viewport_size({'width':320,'height':760})
 page.locator('[data-action=dossier-tab][data-tab=personalize]').click()
 assert page.locator('#dossier-dialog').is_visible()
 assert page.locator('#dossier-dialog').evaluate('(el)=>el.scrollWidth<=el.clientWidth+3'), 'dossier horizontal overflow'
 page.screenshot(path=str(ROOT/'dossier-320.png'),full_page=False)
 assert not errors,errors
 print('PASS: saved poster, dossier tabs, granular progress, edited summary/credits/artwork, persisted changes, 320px responsive, no JS errors')
 browser.close()
