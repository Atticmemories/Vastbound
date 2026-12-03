from pathlib import Path
import json
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
HTML=(ROOT/'Vastbound-Open-Me.html').read_text()
now='2026-11-13T00:00:00.000Z'
def item(id,title,type,genre,rating):
 return {'id':id,'title':title,'type':type,'genre':genre,'status':'Completed' if id=='a' else 'Planning','rating':rating,'progress':0,'addedAt':now,'updatedAt':now}
state={'version':1,'items':[item('a','Jailer','Movie','Action, Drama',9.3),item('b','Jailer 2','Movie','Action, Drama',8.1),item('c','Hollow Knight','Game','Exploration',9.7)],'events':[
 {'id':'s1','itemId':'a','action':'session','at':'2026-11-11T10:00:00.000Z','minutes':90},
 {'id':'s2','itemId':'a','action':'session','at':'2026-11-12T10:00:00.000Z','minutes':60},
 {'id':'s3','itemId':'c','action':'session','at':'2026-11-13T10:00:00.000Z','minutes':110},
], 'settings':{}}
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 for width,height in [(1440,960),(900,720),(390,844),(320,568)]:
  ctx=browser.new_context(viewport={'width':width,'height':height},accept_downloads=True)
  page=ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.evaluate("""(state)=>{let db={'vastbound-local-v1':JSON.stringify(state)};window.__db=db;Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>db[k]??null,setItem:(k,v)=>db[k]=v,removeItem:k=>delete db[k]}})}""",state)
  page.set_content(HTML)
  page.locator('.nav-link[data-page=insights]').click()
  assert page.locator('.atlas-story').count()==1
  assert page.locator('.atlas-figure').count()==5
  assert page.locator('.atlas-title').count()==2
  assert '260 real minutes' in page.locator('.atlas-story').inner_text(),page.locator('.atlas-story').inner_text()
  page.locator('[data-setting-ui=insightType]').select_option('Movie')
  assert '150 real minutes' in page.locator('.atlas-story').inner_text()
  page.locator('[data-action=period][data-period="7"]').click()
  assert page.locator('[data-action=period][data-period="7"]').get_attribute('aria-pressed')=='true'
  assert '7 days' in page.locator('.atlas-disclaimer').inner_text()
  page.locator('[data-setting-ui=insightType]').select_option('Book')
  assert 'The next chapter is unwritten' in page.locator('.atlas-story').inner_text()
  page.locator('[data-setting-ui=insightType]').select_option('All')
  page.locator('[data-action=edit-insights]').click()
  assert page.locator('[data-drag-insight=atlas]').count()==1
  page.locator('[data-action=edit-insights]').click()
  if width==1440:
   with page.expect_download() as dl:page.locator('[data-action=export-atlas]').click()
   csv=dl.value.path().read_text()
   assert 'Logged minutes' in csv and '"260"' in csv
  document_width=page.evaluate('document.documentElement.scrollWidth')
  assert document_width<=width+2,(width,document_width)
  if width in [1440,390]:
   page.screenshot(path=str(ROOT/f'Vastbound-Insights-0.16-{width}.png'),full_page=True)
  assert not errors,(width,errors)
  print('PASS: Atlas browser',width,'filters, charts, export/layout, zero-data, responsive')
  ctx.close()
 browser.close()
