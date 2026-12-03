from pathlib import Path
from playwright.sync_api import sync_playwright
import json
ROOT=Path(__file__).resolve().parents[1]
HTML=(ROOT/'Vastbound-Open-Me.html').read_text()
now='2026-11-01T00:00:00.000Z'
entries=[]
for i in range(14):
 entries.append({'id':f'm{i}','title':('Jailer '+str(i+1)) if i else 'Jailer','type':'Movie','genre':'Action, Drama','status':'Planning','rating':None,'progress':0,'favorite':False,'shelves':'','tags':'','note':'A fairly long personal note '+('A '*70),'addedAt':now,'updatedAt':now,'dossier':{'synopsis':'An exceptionally long synopsis about films, stories and fascinating worlds. '*75,'creators':'A Studio','cast':'One, Two, Three','writers':'A Screenwriter','productionCompanies':'A Studio and Another Company','productionCountries':'India','budget':120000000,'revenue':140000000,'language':'Tamil','runtimeMinutes':165,'gallery':[f'https://image.tmdb.org/t/p/w500/item{n}.jpg' for n in range(15)],'trailerUrl':'https://www.youtube.com/watch?v=abcdefghijk'}})
state={'version':1,'items':entries,'events':[{'id':f'e{n}','itemId':'m0','action':'session','minutes':5,'at':f'2026-11-{1+n%13:02d}T00:00:00.000Z'} for n in range(15)],'settings':{'dossierDock':'right'}}
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 for width,height in [(1280,850),(900,600),(390,844),(320,568)]:
  page=browser.new_page(viewport={'width':width,'height':height},device_scale_factor=1)
  errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
  page.evaluate("""(state)=>{let db={'vastbound-local-v1':JSON.stringify(state)};window.__db=db;Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>db[k]??null,setItem:(k,v)=>db[k]=v,removeItem:k=>delete db[k]}})}""",state)
  page.set_content(HTML)
  page.locator('[data-page=library].nav-link').click()
  page.locator('[data-action=dossier][data-id=m0]').first.click()
  assert page.locator('#dossier-dialog').is_visible()
  def rect_metrics():
   return page.locator('#dossier-dialog').evaluate('''el=>({a:el.scrollHeight,b:el.clientHeight,c:el.scrollWidth,d:el.clientWidth,body:el.querySelector('.stage-body').scrollHeight,bodyClient:el.querySelector('.stage-body').clientHeight})''')
  def fit(tag):
   met=rect_metrics();assert met['a']<=met['b']+2 and met['c']<=met['d']+2, (tag,width,height,met)
   assert met['body']<=met['bodyClient']+2,(tag,width,height,met)
  fit('story')
  if width in [1280,320]:page.screenshot(path=str(ROOT/f'fixed-dossier-story-{width}.png'),full_page=False)
  assert page.locator('.stage-body').is_visible()
  assert page.locator('.stage-page-nav').count()==1
  page.locator('[data-action=dossier-subpage][data-direction="1"]').click()
  assert page.locator('.stage-content-header .eyebrow').count()==1
  fit('credits/story page')
  page.locator('[data-action=dossier-story-jump]').filter(has_text='My notes').click()
  assert 'YOUR PRIVATE NOTE' in page.locator('.stage-content-header').inner_text()
  fit('notes jump')
  page.locator('[data-action=dossier-story-jump]').filter(has_text='Full credits').click()
  assert 'PRODUCTION & CREDITS' in page.locator('.stage-content-header').inner_text()
  fit('credits jump')
  page.locator('[data-action=dossier-tab][data-tab=tracking]').click()
  fit('tracking')
  page.locator('#dossier-tracking [name=rating]').fill('9.3')
  page.locator('#dossier-tracking [name=queue-watchlist]').check()
  page.locator('#dossier-tracking button[type=submit]').click()
  page.wait_for_timeout(100)
  assert page.locator('#dossier-tracking [name=rating]').input_value()=='9.3'
  page.locator('[data-action=dossier-tab][data-tab=gallery]').click()
  fit('gallery')
  page.locator('[data-action=dossier-tab][data-tab=history]').click()
  fit('history')
  page.locator('[data-action=dossier-tab][data-tab=personalize]').click()
  fit('metadata')
  page.locator('[data-action=dossier-subpage][data-direction="1"]').click()
  assert page.locator('.stage-editor-form').is_visible()
  fit('metadata next')
  page.locator('[data-action=dossier-related-open]').click()
  drawer=page.locator('.stage-related-drawer')
  assert drawer.is_visible()
  ov=drawer.evaluate('''el=>({sh:el.scrollHeight,ch:el.clientHeight,overflow:getComputedStyle(el).overflowY,position:getComputedStyle(el).position})''')
  assert ov['overflow']=='auto' and ov['position']=='absolute', (width,ov)
  assert ov['sh']>ov['ch'],(width,ov)
  fit('drawer open')
  if width in [1280,320]:page.screenshot(path=str(ROOT/f'fixed-dossier-drawer-{width}.png'),full_page=False)
  page.locator('[data-action=dossier-related-close]').last.click()
  assert drawer.count()==0
  page.locator('[data-action=dossier-next]').click()
  assert page.locator('.stage-title h2').inner_text()!='Jailer'
  page.locator('[data-action=dossier-close]').click()
  assert not page.locator('#dossier-dialog').is_visible()
  assert not errors,(width,errors)
  if width in [1280,320]:page.screenshot(path=str(ROOT/f'fixed-dossier-{width}.png'),full_page=False)
  print(f'PASS: {width}x{height} fixed viewport, pages, private tracking, separately scrolling drawer, navigation')
  page.close()
 browser.close()
