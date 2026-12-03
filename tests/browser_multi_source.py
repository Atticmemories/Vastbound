"""Federated fallback UI: three book sources, keyless anime, individual 429 failures."""
from pathlib import Path
from playwright.sync_api import sync_playwright
HTML=(Path(__file__).resolve().parents[1]/'Vastbound-Open-Me.html').read_text()
STUB='''(state)=>{
 Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>state[k]??null,setItem:(k,v)=>state[k]=v,removeItem:k=>delete state[k],get length(){return Object.keys(state).length}}});
 window.__state=state;window.__broken=false;window.__calls=[];
 window.fetch=async(url)=>{
  const u=String(url);window.__calls.push(u);
  if(u.includes('openlibrary.org'))return {ok:true,status:200,json:async()=>({numFound:1,docs:[{key:'/works/OL888W',title:'Starlight Diary'}]})};
  if(u.includes('googleapis.com/books'))return {ok:true,status:200,json:async()=>({totalItems:1,items:[{id:'GB_888',volumeInfo:{title:'Starlight Diary',authors:['J. Doe'],imageLinks:{thumbnail:'http://books.google.com/books/content?id=888'}}}]})};
  if(u.includes('gutendex.com'))return window.__broken?{ok:false,status:429,json:async()=>({})}:{ok:true,status:200,json:async()=>({count:1,next:null,results:[{id:123,title:'Starlight Diary',authors:[]}]})};
  if(u.includes('kitsu.app'))return {ok:true,status:200,json:async()=>({data:[{id:'202',attributes:{canonicalTitle:'Starlight Anime',startDate:'2018-01-01',posterImage:{small:'https://media.kitsu.app/a.jpg'}}}],links:{next:null}})};
  if(u.includes('wikidata'))return {ok:true,status:200,json:async()=>({search:[{id:'Q10001',label:'Starlight Anime',description:'2018 Japanese anime television series'}]})};
  throw Error('Unexpected request: '+u);
 };
}'''
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 page=browser.new_page(viewport={'width':1180,'height':900});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.evaluate(STUB,{})
 page.set_content(HTML,wait_until='load');page.locator('.home-page').wait_for(timeout=9000)
 page.locator('.nav-link[data-page=catalog]').click()
 page.locator('#catalog-type').select_option('Book');page.locator('#catalog-query').fill('Starlight Diary');page.locator('#catalog-form button[type=submit]').click()
 page.get_by_role('heading',name='Starlight Diary').first.wait_for(timeout=8000)
 assert page.get_by_role('heading',name='Starlight Diary').count()==3
 section=page.get_by_label('Search provider coverage')
 assert '3 independent source(s)' in section.inner_text()
 for expected in ['Open Library','Google Books','Project Gutenberg']:
  assert expected in section.inner_text(),section.inner_text()
 page.evaluate('window.__broken=true');page.locator('#catalog-form button[type=submit]').click()
 page.get_by_text('Catalog rate limit reached.',exact=False).wait_for(timeout=8000)
 assert page.get_by_role('heading',name='Starlight Diary').count()==2
 assert '2 responding' in section.inner_text()
 page.locator('#catalog-type').select_option('Anime');page.locator('#catalog-query').fill('Starlight Anime');page.locator('#catalog-form button[type=submit]').click()
 page.get_by_role('heading',name='Starlight Anime').first.wait_for(timeout=8000)
 assert page.get_by_role('heading',name='Starlight Anime').count()==2
 assert 'Kitsu' in section.inner_text() and 'Wikidata' in section.inner_text()
 assert errors==[],errors
 print('PASS: 3-book-source UI, degraded 429 still shows 2 sources, experimental anime plus Wikidata, canonical identity and no JS errors')
 browser.close()
