"""Large collection UI and bulk behavior in restricted standalone compatibility origin."""
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1];HTML=(ROOT/'Vastbound-Open-Me.html').read_text()
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 page=browser.new_page(viewport={'width':1280,'height':850})
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.evaluate('''() => {const now='2026-01-01T00:00:00.000Z';let state={version:1,items:[],events:[],settings:{}};
  const types=['Movie','TV','Anime','Manga','Game','Book','Comic','Music'];
  for(let i=0;i<5000;i++)state.items.push({id:'z'+i,title:'Collection '+i,type:types[i%8],status:'Planning',genre:'Fantasy',rating:null,progress:0,progressCurrent:null,progressTotal:null,progressUnit:'custom',favorite:false,shelves:'',tags:'',note:'',releaseDate:'',addedAt:now,updatedAt:now});
  for(let i=0;i<18000;i++)state.events.push({id:'e'+i,itemId:'z'+(i%5000),action:'session',at:now,minutes:11});
  window.__storage={'vastbound-local-v1':JSON.stringify(state)};
  Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem(k){return window.__storage[k]??null},setItem(k,v){window.__storage[k]=v}}});
 }''')
 page.set_content(HTML,wait_until='load');page.locator('.home-page').wait_for(timeout=30000)
 page.locator('[data-page=library].nav-link').click()
 assert page.locator('.media-card').count()==48
 assert page.get_by_text('Page 1',exact=False).count()>=1
 page.locator('[data-action=library-page][data-page-step="1"]').click()
 assert page.locator('.media-card').count()==48
 page.locator('[data-action=view][data-view=table]').click()
 page.locator('.library-table tbody tr').first.wait_for(timeout=10000)
 assert page.locator('.library-table tbody tr').count()==100
 assert not errors,errors
 print('PASS: Chromium 5,000 titles / 18,000 sessions rendered paginated grid and table without uncaught exceptions')
 browser.close()
