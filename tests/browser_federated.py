"""Federated search E2E smoke against the actual self-contained app, provider calls mocked."""
from playwright.sync_api import sync_playwright
from pathlib import Path
HTML=(Path(__file__).resolve().parents[1]/'Vastbound-Open-Me.html').read_text(encoding='utf8')
JS='''(store)=>{
 Object.defineProperty(window,'localStorage',{configurable:true,value:{setItem(k,v){store[k]=v},getItem(k){return store[k]??null},removeItem(k){delete store[k]},get length(){return Object.keys(store).length}}});
 window.__store=store;window.__calls=[];window.__wikiFail=false;
 window.fetch=async(url)=>{
  const u=new URL(String(url), 'http://localhost');window.__calls.push(String(url));
  if(u.hostname==='itunes.apple.com')return {ok:true,status:200,json:async()=>({results:[{trackId:100,trackName:'Jailer',artistName:'Movie studio',artworkUrl100:'https://is1-ssl.mzstatic.com/100.jpg'}]})};
  if(u.hostname==='www.wikidata.org'){
    if(window.__wikiFail)return {ok:false,status:429,json:async()=>({})};
    return {ok:true,status:200,json:async()=>u.searchParams.get('continue')?({search:[{id:'Q210',label:'Jailer 3',description:'2028 Tamil film'}]}):({search:[{id:'Q200',label:'Jailer 2',description:'2026 Tamil film'}], 'search-continue':50})};
  }
  throw Error('unexpected fetch '+url);
 };
}'''
def load(page,store):
 page.evaluate(JS,store);page.set_content(HTML,wait_until='load');page.locator('.home-page').wait_for(timeout=9000)
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 context=browser.new_context(viewport={'width':1180,'height':850});page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));load(page,{})
 page.locator('.nav-link[data-page=catalog]').click()
 page.locator('#catalog-type').select_option('Movie');page.locator('#catalog-query').fill('Jailer');page.locator('#catalog-form button[type=submit]').click()
 page.get_by_role('heading',name='Jailer 2').wait_for(timeout=6000)
 assert page.get_by_role('heading',name='Jailer',exact=True).count()==1
 assert page.get_by_label('Search provider coverage').get_by_text('Apple Search',exact=False).count()==1
 assert page.get_by_label('Search provider coverage').get_by_text('Wikidata',exact=False).count()==1
 page.locator('[data-action=catalog-more]').click();page.get_by_role('heading',name='Jailer 3').wait_for(timeout=6000)
 assert len([u for u in page.evaluate('window.__calls') if 'itunes.apple.com' in u])==1
 assert len([u for u in page.evaluate('window.__calls') if 'wikidata.org' in u])==2
 assert page.locator('[data-action=catalog-more]').count()==0
 page.get_by_role('heading',name='Jailer 2').locator('..').locator('..').locator('[data-action=catalog-add]').first.click()
 page.get_by_role('button',name='✓ In library').wait_for(timeout=6000)
 state=page.evaluate('JSON.parse(window.__store["vastbound-local-v1"])')
 assert len(state['items'])==1 and state['items'][0]['title']=='Jailer 2',state.get('items')
 # Re-search with one rate-limited provider: still show Apple's result.
 page.evaluate('window.__wikiFail=true');page.locator('#catalog-form button[type=submit]').click()
 page.get_by_role('heading',name='Jailer',exact=True).wait_for(timeout=6000)
 page.get_by_text('Catalog rate limit reached.',exact=False).wait_for(timeout=6000)
 assert page.get_by_role('heading',name='Jailer',exact=True).count()==1
 assert page.locator('[data-action=catalog-more]').count()==1
 # Explore Search uses the same two-source mechanism.
 page.locator('.nav-link[data-page=explore]').click();page.locator('[data-action=explore-category][data-category=Movie]').first.click()
 page.locator('#explore-form input[name=exploreQuery]').fill('Jailer');page.locator('#explore-form button[type=submit]').click()
 page.get_by_role('heading',name='Jailer',exact=True).wait_for(timeout=6000)
 assert page.get_by_label('Explore search coverage').count()==1
 assert errors==[],errors
 print('PASS: browser federated film search, independent page cursors, save correct row, failed source does not hide available results, Explore reuses federation')
 mobile=browser.new_context(viewport={'width':320,'height':750},is_mobile=True);m=mobile.new_page();load(m,{})
 m.locator('.nav-link[data-page=catalog]').click();m.locator('#catalog-query').fill('Jailer');m.locator('#catalog-form button[type=submit]').click()
 m.get_by_role('heading',name='Jailer 2').wait_for(timeout=6000)
 metrics=m.evaluate('({scroll:document.documentElement.scrollWidth,client:document.documentElement.clientWidth})')
 assert metrics['scroll']<=metrics['client']+1,metrics
 print('PASS: federated provider status and results fit 320px viewport')
 browser.close()
