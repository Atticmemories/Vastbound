"""Vastbound v0.14 pre-save Discovery Dossier, mocked public provider, real Chromium UI."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import json
ROOT=Path(__file__).resolve().parents[1]
HTML=(ROOT/'Vastbound-Open-Me.html').read_text()
CANDIDATE={'provider':'tmdb','id':'157336','type':'Movie','title':'Beyond the Stars','genre':'Science Fiction','year':2014,
 'description':'A story about exploration in deep space.','poster':'https://image.tmdb.org/t/p/w500/first.jpg','banner':'https://image.tmdb.org/t/p/w1280/wide.jpg'}
SCRIPT='''(state)=>{
 Object.defineProperty(window,'localStorage',{configurable:true,value:{setItem(k,v){state[k]=v},getItem(k){return state[k]??null},removeItem(k){delete state[k]},get length(){return Object.keys(state).length}}});
 window.__store=state;window.__requests=[];
 window.fetch=async(url,opts={})=>{window.__requests.push(String(url));const u=String(url);
  if(u.startsWith('/api/catalog/detail'))return {ok:true,status:200,json:async()=>({id:157336,title:'Beyond the Stars',overview:'A detailed movie story from the provider.',director:'A. Director',writers:'W. Writer',cast:['A. Actor','B. Actor'],production_companies:'Northern Studio',production_countries:'India',budget:10000000,revenue:25000000,runtime:165,original_language:'en',poster:'https://image.tmdb.org/t/p/w500/second.jpg',backdrop:'https://image.tmdb.org/t/p/w1280/wide.jpg',trailer:'https://www.youtube.com/watch?v=abcdefghijk',gallery:['https://image.tmdb.org/t/p/w500/second.jpg','https://image.tmdb.org/t/p/w500/third.jpg']})};
  throw Error('unexpected request '+url);
 };
}'''

def create(page,store):
 page.evaluate(SCRIPT,store)
 page.set_content(HTML,wait_until='load')
 page.locator('.home-page').wait_for(timeout=9000)
 page.evaluate('(candidate)=>{catalogResults=[candidate];showCatalogDetails("catalog",0)}',CANDIDATE)
 page.locator('#atlas-details.preview-unused').count()
 page.locator('.preview-shell').wait_for(timeout=5000)

def fit(page):
 info=page.locator('#atlas-details').evaluate('e=>({width:e.clientWidth,scrollWidth:e.scrollWidth,height:e.clientHeight,scrollHeight:e.scrollHeight,mainHeight:e.querySelector(".preview-content").clientHeight,mainScrollHeight:e.querySelector(".preview-content").scrollHeight})')
 assert info['scrollWidth']<=info['width']+2,info
 assert info['scrollHeight']<=info['height']+2,info
 assert info['mainScrollHeight']<=info['mainHeight']+2,info

with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 for width,height in [(1280,850),(900,600),(390,844),(320,568)]:
  ctx=b.new_context(viewport={'width':width,'height':height})
  page=ctx.new_page();errs=[];page.on('pageerror',lambda e:errs.append(str(e)))
  store={};create(page,store)
  fit(page)
  assert page.locator('.preview-hero-title h2').inner_text()=='Beyond the Stars'
  page.locator('[data-action=preview-enrich]').click()
  page.get_by_text('Additional source details loaded.',exact=False).wait_for(timeout=9000)
  page.locator('[data-action=preview-tab][data-tab=credits]').click()
  assert 'Northern Studio' in page.locator('.preview-credit-grid').inner_text()
  page.locator('[data-action=preview-page][data-step="1"]').click()
  assert '10000000' in page.locator('.preview-credit-grid').inner_text()
  fit(page)
  page.locator('[data-action=preview-tab][data-tab=artwork]').click()
  assert page.locator('.preview-art-tile').count()>=3
  page.locator('[data-action=preview-poster][data-url="https://image.tmdb.org/t/p/w500/second.jpg"]').click()
  assert page.locator('.preview-hero-poster img').get_attribute('src').endswith('/second.jpg')
  page.locator('[data-action=preview-tab][data-tab=tracking]').click()
  page.locator('#preview-tracking-form [name=status]').select_option('In progress')
  page.locator('#preview-tracking-form [name=rating]').fill('9.3')
  page.locator('#preview-tracking-form [name=shelves]').fill('Weekend picks')
  page.locator('#preview-tracking-form [name=favorite]').check()
  page.locator('#preview-tracking-form [name=watchlist]').check()
  page.locator('#preview-tracking-form [name=backlog]').check()
  page.locator('[data-action=preview-tab][data-tab=story]').click()
  page.locator('[data-action=preview-tab][data-tab=tracking]').click()
  assert page.locator('#preview-tracking-form [name=rating]').input_value()=='9.3'
  assert page.locator('#preview-tracking-form [name=watchlist]').is_checked()
  fit(page)
  if width==1280:page.screenshot(path=str(ROOT/'Discovery-Dossier-Desktop.png'))
  if width==320:page.screenshot(path=str(ROOT/'Discovery-Dossier-Mobile.png'))
  page.locator('[data-action=preview-save]').click()
  page.locator('#dossier-dialog').wait_for(state='visible',timeout=9000)
  state=json.loads(page.evaluate('window.__store["vastbound-local-v1"]'))
  assert len(state['items'])==1,state
  item=state['items'][0]
  assert item['rating']==9.3 and item['status']=='In progress'
  assert item['favorite'] and 'watchlist' in item['queues'] and 'backlog' in item['queues']
  assert item['shelves']=='Weekend picks'
  assert item['dossier']['coverUrl'].endswith('/second.jpg')
  assert item['dossier']['productionCompanies']=='Northern Studio'
  assert item['source']['provider']=='tmdb' and item['source']['id']=='157336'
  assert 'rating=' not in ' '.join(page.evaluate('window.__requests'))
  page.locator('[data-action=dossier-close]').click()
  page.locator('.nav-link[data-page=library]').click()
  page.get_by_role('button',name='Beyond the Stars').first.click()
  assert page.locator('#dossier-dialog').is_visible()
  assert not errs,(width,errs)
  print('PASS discovery dossier:',width,height,'save/artwork/private controls/persistence/fixed viewport')
  ctx.close()
 b.close()
