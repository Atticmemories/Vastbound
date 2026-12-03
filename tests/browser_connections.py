from pathlib import Path
import json
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
HTML=(ROOT/'Vastbound-Open-Me.html').read_text()
now='2026-11-14T05:00:00.000Z'
def item(id,title,kind):
 return {'id':id,'title':title,'type':kind,'genre':'Action, Drama','status':'Planning','rating':9.3 if id=='a' else None,'progress':0,'favorite':False,'shelves':'','tags':'','note':'Personal note' if id=='a' else '', 'addedAt':now,'updatedAt':now}
state={'version':1,'items':[item('a','Jailer','Movie'),item('b','Jailer 2','Movie'),item('c','The Novel','Book'),item('d','The Screen Adaptation','TV')], 'events':[], 'settings':{'dossierDock':'right'}}
state['items'][1]['connections']=[{'id':'c','kind':'adaptation'}]
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 for width,height in [(1280,850),(900,600),(390,844),(320,568)]:
  page=browser.new_page(viewport={'width':width,'height':height})
  errors=[];page.on('pageerror',lambda error:errors.append(str(error)))
  page.evaluate("""(state)=>{let db={'vastbound-local-v1':JSON.stringify(state)};window.__db=db;Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>db[k]??null,setItem:(k,v)=>db[k]=v,removeItem:k=>delete db[k]}})}""",state)
  page.set_content(HTML)
  page.locator('[data-page=library].nav-link').click()
  page.locator('[data-action=dossier][data-id=a]').first.click()
  page.locator('[data-action=dossier-tab][data-tab=connections]').click()
  assert page.locator('.stage-connections').is_visible()
  page.locator('#connection-query').fill('Jailer 2')
  assert page.locator('[data-action=connection-link][data-id=b]').count()==1
  page.locator('#connection-kind').select_option('sequel')
  page.locator('[data-action=connection-link][data-id=b]').click()
  page.wait_for_timeout(220)
  assert 'Next sequel' in page.locator('.connection-tiles').inner_text()
  assert page.locator('.connection-open').count()==1
  page.locator('[data-action=connections-scope][data-scope=universe]').click()
  assert page.locator('.connection-open').count()==2
  assert 'The Novel' in page.locator('.connection-tiles').inner_text()
  page.locator('[data-action=connections-scope][data-scope=direct]').click()
  if width==1280:page.screenshot(path=str(ROOT/'Connections-Desktop.png'))
  if width==320:page.screenshot(path=str(ROOT/'Connections-Mobile.png'))
  # The main dossier must never become a vertically scrolling document.
  stats=page.evaluate("""()=>{let dialog=document.querySelector('#dossier-dialog'),shell=document.querySelector('.stage-shell');return {viewport:innerWidth, docWidth:document.documentElement.scrollWidth, shellWidth:shell.scrollWidth,shellClient:shell.clientWidth, shellHeight:shell.scrollHeight,shellClientHeight:shell.clientHeight,dialogScroll:dialog.scrollHeight,dialogClient:dialog.clientHeight}}""")
  assert stats['docWidth']<=stats['viewport']+1,stats
  assert stats['shellWidth']<=stats['shellClient']+2,stats
  assert stats['shellHeight']<=stats['shellClientHeight']+2,stats
  page.locator('.connection-open').click()
  assert page.locator('.stage-title h2').inner_text()=='Jailer 2'
  page.locator('[data-action=dossier-tab][data-tab=connections]').click()
  assert 'Preceded by' in page.locator('.connection-tiles').inner_text()
  page.locator('[data-action=connection-unlink][data-id=a]').click()
  page.wait_for_timeout(220)
  assert page.locator('[data-action=connection-open][data-id=a]').count()==0
  assert page.locator('[data-action=connection-open][data-id=c]').count()==1
  stored=json.loads(page.evaluate("window.__db['vastbound-local-v1']"))
  assert next(x for x in stored['items'] if x['id']=='a')['rating']==9.3
  assert next(x for x in stored['items'] if x['id']=='a')['note']=='Personal note'
  assert not errors,errors
  page.close()
  print(f'PASS connections browser {width}x{height}: link, reverse, navigate, unlink, local save, fixed-frame')
 browser.close()
