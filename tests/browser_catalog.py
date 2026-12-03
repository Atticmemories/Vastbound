"""Offline browser contract test: mocked provider responses, no internet or external credentials."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import json
HTML=(Path(__file__).resolve().parents[1]/'Vastbound-Open-Me.html').read_text()
MOCK="""(state) => {
  Object.defineProperty(window,'localStorage',{configurable:true,value:{setItem(k,v){state[k]=v},getItem(k){return state[k]??null},removeItem(k){delete state[k]},get length(){return Object.keys(state).length}}});
  window.__store=state;window.__requests=[];
  window.fetch=async(url,opts={})=>{
    const address=String(url);window.__requests.push({url:address,method:opts.method||'GET',body:opts.body||''});
    if(window.__brokenCatalog)return {ok:false,status:429,json:async()=>({})};
    if(address.includes('openlibrary.org'))return {ok:true,status:200,json:async()=>({docs:[{key:'/works/OL5555W',title:'Amazing <Book>',author_name:['Some Author'],first_publish_year:2003,subject:['Fantasy']}]})};
    if(address.includes('kitsu.app'))return {ok:true,status:200,json:async()=>({data:[{id:'777',attributes:{canonicalTitle:'Wonderful Anime',startDate:'2020-01-01',episodeCount:12,posterImage:{small:'https://media.kitsu.app/cover.jpg'}}}],links:{next:null}})};
    if(address.includes('googleapis.com/books'))return {ok:true,status:200,json:async()=>({items:[],totalItems:0})};
    if(address.includes('gutendex.com'))return {ok:true,status:200,json:async()=>({results:[],next:null,count:0})};
    if(address.includes('wikidata.org'))return {ok:true,status:200,json:async()=>({search:[{id:'Q1234',label:'Stardew',description:'2016 video game'}]})};
    if(address.includes('api.tvmaze.com'))return {ok:true,status:200,json:async()=>[{show:{id:909,name:'Another Show',premiered:'2015-01-01',genres:['Drama']}}]};
    throw Error('Unexpected fetch request '+address);
  };
}"""
def load(page,stored):
    page.evaluate(MOCK,stored)
    page.set_content(HTML,wait_until='load')
    page.locator('.home-page').wait_for(timeout=9000)
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
    ctx=browser.new_context(viewport={'width':1230,'height':900});page=ctx.new_page();errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    load(page,{})
    page.locator('.nav-link[data-page=catalog]').click()
    assert page.locator('.catalog-page.atlas-page').count()==1
    page.locator('#catalog-type').select_option('Book')
    page.locator('#catalog-query').fill('Amazing')
    page.locator('#catalog-form button[type=submit]').click()
    page.get_by_role('heading',name='Amazing <Book>').wait_for(timeout=5000)
    assert '<script>' not in page.locator('.atlas-results').inner_html()
    assert page.locator('[data-action=catalog-add]').count()==1
    page.locator('[data-action=catalog-add]').click()
    page.get_by_role('button',name='✓ In library').wait_for(timeout=5000)
    assert page.locator('[data-action=catalog-add]').count()==0
    # Duplicate search result must resolve to same saved item.
    page.locator('#catalog-form button[type=submit]').click()
    page.get_by_role('button',name='✓ In library').wait_for(timeout=5000)
    page.get_by_role('button',name='✓ In library').click()
    page.locator('#dossier-dialog').wait_for(state='visible')
    page.locator('[data-action=dossier-edit]').click()
    page.locator('#media-dialog').wait_for(state='visible')
    page.locator('#media-form [name=title]').fill('Renamed Book')
    page.locator('#media-form [type=submit]').click()
    page.locator('#media-dialog').wait_for(state='hidden',timeout=5000)
    page.locator('#catalog-form button[type=submit]').click()
    page.get_by_role('button',name='✓ In library').wait_for(timeout=5000)
    page.locator('.nav-link[data-page=library]').click()
    page.get_by_text('Renamed Book',exact=True).wait_for()
    assert page.get_by_text('Renamed Book',exact=True).count()==1
    store=page.evaluate('window.__store')
    raw=json.loads(store['vastbound-local-v1'])
    assert len(raw['items'])==1
    assert raw['items'][0]['source']['provider']=='openlibrary',raw['items'][0]
    # Failure preserves library and offers manual option.
    page.locator('.nav-link[data-page=catalog]').click()
    page.evaluate('window.__brokenCatalog=true')
    page.locator('#catalog-form button[type=submit]').click()
    page.get_by_text('Catalog rate limit reached.',exact=False).wait_for(timeout=5000)
    page.locator('#catalog-type').select_option('Game')
    page.locator('#catalog-form button[type=submit]').click()
    page.get_by_text('Catalog rate limit reached.',exact=False).wait_for(timeout=5000)
    assert len(page.evaluate('JSON.parse(window.__store["vastbound-local-v1"]).items'))==1
    # Anime should use a working keyless catalog even without AniList.
    page.close();page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)));load(page,store)
    page.locator('.nav-link[data-page=catalog]').click()
    page.locator('#catalog-type').select_option('Anime')
    page.locator('#catalog-query').fill('Wonderful')
    page.locator('#catalog-form button[type=submit]').click()
    page.get_by_role('heading',name='Wonderful Anime').wait_for(timeout=5000)
    assert page.get_by_text('Kitsu',exact=False).count()>=1
    assert len(page.evaluate('JSON.parse(window.__store["vastbound-local-v1"]).items'))==1
    print('PASS: catalog lookup, canonical save/rename/reload, XSS escaping, rate limit and keyless anime fallback')
    mobile=browser.new_context(viewport={'width':320,'height':780},is_mobile=True)
    page2=mobile.new_page();load(page2,{})
    page2.locator('.nav-link[data-page=catalog]').click()
    page2.locator('#catalog-type').select_option('Book')
    page2.locator('#catalog-query').fill('Amazing')
    page2.locator('#catalog-form button[type=submit]').click()
    page2.get_by_role('heading',name='Amazing <Book>').wait_for(timeout=5000)
    metrics=page2.evaluate('({scroll:document.documentElement.scrollWidth,inner:innerWidth})')
    assert metrics['scroll']<=metrics['inner']+1,metrics
    print('PASS: 320px catalog view without horizontal overflow')
    # An existing manually tracked book is linked without replacing personal data.
    linked_ctx=browser.new_context(viewport={'width':1110,'height':760})
    linked_page=linked_ctx.new_page();linked_errors=[]
    linked_page.on('pageerror',lambda e:linked_errors.append(str(e)))
    load(linked_page,{})
    linked_page.locator('.nav-link[data-page=library]').click();linked_page.locator('[data-action=add]').first.click()
    form=linked_page.locator('#media-form')
    form.locator('[name=title]').fill('Amazing <Book>')
    form.locator('[name=type]').select_option('Book')
    form.locator('[name=rating]').fill('8.2')
    form.locator('[name=note]').fill('Personal private note: not for providers')
    form.locator('[type=submit]').click()
    linked_page.locator('#media-dialog').wait_for(state='hidden')
    linked_page.locator('.nav-link[data-page=catalog]').click()
    linked_page.locator('#catalog-type').select_option('Book')
    linked_page.locator('#catalog-query').fill('Amazing')
    linked_page.locator('#catalog-form button[type=submit]').click()
    linked_page.get_by_role('button',name='↗ Link saved record').wait_for(timeout=5000)
    linked_page.locator('[data-action=catalog-link]').click()
    linked_page.get_by_role('button',name='✓ In library').wait_for(timeout=5000)
    lib=linked_page.evaluate('JSON.parse(window.__store["vastbound-local-v1"])')
    assert len(lib['items'])==1
    assert lib['items'][0]['rating']==8.2
    assert lib['items'][0]['note']=='Personal private note: not for providers'
    assert lib['items'][0]['source']['id']=='OL5555W'
    assert all('Personal private note' not in str(request) for request in linked_page.evaluate('window.__requests'))
    assert linked_errors==[],linked_errors
    print('PASS: manual-record linking preserves ratings and private notes; no private data in catalog requests')
    browser.close()
