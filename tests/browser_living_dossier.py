from pathlib import Path
import json
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
HTML=(ROOT/'Vastbound-Open-Me.html').read_text()
now='2026-11-01T00:00:00.000Z'
def entry(id,title,type,genre,position):
 return {'id':id,'title':title,'type':type,'genre':genre,'status':'Planning','rating':None,'progress':0,'favorite':False,'shelves':'', 'tags':'','note':'','addedAt':now,'updatedAt':now,
 'dossier':{'synopsis':'A meaningful description','productionCompanies':'A Studio','budget':12345678,'revenue':23456789,'gallery':['https://image.tmdb.org/t/p/w500/test.jpg'],'trailerUrl':'https://www.youtube.com/watch?v=abcdefghijk'}}
state={'version':1,'items':[entry('a','Jailer','Movie','Action, Drama',0),entry('b','Jailer 2','Movie','Action',1),entry('c','Game One','Game','Action',2),entry('d','Other film','Movie','Drama',3)],'events':[],'settings':{'dossierDock':'right'}}
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 page=browser.new_page(viewport={'width':1280,'height':850});errors=[]
 page.on('pageerror',lambda error: errors.append(str(error)))
 page.evaluate("""(state)=>{let db={'vastbound-local-v1':JSON.stringify(state)};window.__db=db;Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>db[k]??null,setItem:(k,v)=>db[k]=v,removeItem:k=>delete db[k]}})}""",state)
 page.set_content(HTML)
 page.locator('[data-page=library].nav-link').click()
 page.locator('[data-action=filter][data-type=Movie]').click()
 page.locator('[data-action=dossier][data-id=a]').first.click()
 assert page.locator('#dossier-dialog').is_visible()
 assert page.locator('.stage-title h2').inner_text()=='Jailer'
 assert page.locator('.stage-neighbors').inner_text().find('1 / 3')>=0
 assert 'A Studio' in page.locator('#dossier-dialog').inner_text()
 assert 'A Studio' in page.locator('#dossier-dialog').inner_text()
 page.locator('[data-action=dossier-tab][data-tab=tracking]').click()
 page.locator('#dossier-tracking [name=status]').select_option('In progress')
 page.locator('#dossier-tracking [name=rating]').fill('9.3')
 page.locator('#dossier-tracking [name=shelves]').fill('Favorites, Weekend')
 page.locator('#dossier-tracking [name=queue-watchlist]').check()
 page.locator('#dossier-tracking [name=queue-backlog]').check()
 page.locator('#dossier-tracking [name=favorite]').check()
 page.locator('#dossier-tracking button[type=submit]').click()
 page.wait_for_timeout(180)
 stored=json.loads(page.evaluate("window.__db['vastbound-local-v1']"))
 record=next(x for x in stored['items'] if x['id']=='a')
 assert record['rating']==9.3 and record['status']=='In progress' and record['favorite']==True
 assert record['queues']==['watchlist','backlog']
 assert record['shelves']=='Favorites, Weekend'
 assert page.locator('.stage-tags').inner_text().find('9.3')>=0
 page.locator('[data-action=dossier-tab][data-tab=gallery]').click()
 assert page.locator('.stage-gallery-grid img').count()==1
 assert page.locator('.stage-trailer').get_attribute('href')=='https://www.youtube.com/watch?v=abcdefghijk'
 page.locator('[data-action=dossier-next]').click()
 assert page.locator('.stage-title h2').inner_text()=='Jailer 2'
 page.keyboard.press('ArrowRight')
 assert page.locator('.stage-title h2').inner_text()=='Other film'
 page.keyboard.press('ArrowRight')
 assert page.locator('.stage-title h2').inner_text()=='Other film', 'Arrow key should not leave filtered list'
 page.keyboard.press('ArrowLeft')
 assert page.locator('.stage-title h2').inner_text()=='Jailer 2'
 page.locator('#living-dock-select').select_option('overlay')
 page.wait_for_timeout(180)
 assert page.locator('.living-related').count()==0
 page.locator('[data-action=dossier-related-open]').click()
 assert page.locator('.living-related').count()==1
 page.locator('[data-action=dossier-related]').first.click()
 assert page.locator('#dossier-dialog').is_visible()
 assert page.locator('.stage-title h2').inner_text() != ''
 page.locator('[data-action=dossier-close]').click()
 assert not page.locator('#dossier-dialog').is_visible()
 # Reopen saved rating and queues, demonstrating persistence and no separate record.
 page.locator('[data-action=dossier][data-id=a]').first.click()
 page.locator('[data-action=dossier-tab][data-tab=tracking]').click()
 assert page.locator('#dossier-tracking [name=rating]').input_value()=='9.3'
 assert page.locator('#dossier-tracking [name=queue-backlog]').is_checked()
 page.screenshot(path=str(ROOT/'Vastbound-Living-Dossier-Preview.png'),full_page=False)
 page.set_viewport_size({'width':320,'height':760})
 page.locator('[data-action=dossier-tab][data-tab=personalize]').click()
 assert page.locator('#dossier-dialog').evaluate('(el)=>el.scrollWidth<=el.clientWidth+3'), '320px horizontal overflow'
 assert not errors,errors
 print('PASS: Living Dossier tracking, private rating, lists, gallery, trailer, filtered arrows, keyboard, recommendations, persistence, 320px')
 browser.close()
