"""Standalone browser UI regression with controlled local storage and metadata sources."""
from pathlib import Path
from playwright.sync_api import sync_playwright
HTML=(Path(__file__).resolve().parents[1]/'Vastbound-Open-Me.html').read_text()
STUB="""(state)=>{
 Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>state[k]??null,setItem:(k,v)=>{state[k]=v},removeItem:k=>{delete state[k]},key:i=>Object.keys(state)[i]||null,get length(){return Object.keys(state).length}}});
 window.__state=state;window.__requests=[];
 window.fetch=async(input)=>{
  const url=String(input);window.__requests.push(url);
  if(url.includes('googleapis.com/books'))return {ok:true,status:200,json:async()=>({items:[],totalItems:0})};
  if(url.includes('gutendex.com'))return {ok:true,status:200,json:async()=>({results:[],next:null,count:0})};
  if(url.includes('openlibrary.org')){
   const page=Number(new URL(url).searchParams.get('page')||1);
   return {ok:true,status:200,json:async()=>({numFound:95,start:(page-1)*30,docs:Array.from({length:30},(_,i)=>({key:`/works/OL${(page-1)*30+i+1000}W`,title:`Story ${((page-1)*30+i+1)}`,author_name:['Author'],cover_i:900+i,first_publish_year:2010}))})};
  }
  if(url.includes('api.tvmaze.com/shows?page=')){
   return {ok:true,status:200,json:async()=>Array.from({length:240},(_,i)=>({id:100+i,name:`Show ${i}`,image:{medium:'https://static.tvmaze.com/posters/a.jpg'}}))};
  }
  if(url.includes('itunes.apple.com'))return {ok:true,status:200,json:async()=>({results:[{trackId:999,trackName:'Jailer',artistName:'Director',artworkUrl100:'https://is1-ssl.mzstatic.com/some.jpg'}]})};
  if(url.includes('wikidata.org'))return {ok:true,status:200,json:async()=>({search:[{id:'Q22331',label:'Jailer 2',description:'2026 Tamil-language Indian film'}]})};
  throw Error('Unexpected fetch '+url);
 };
}"""

def load(page,state):
    page.evaluate(STUB,state)
    page.set_content(HTML,wait_until='load')
    page.locator('.home-page').wait_for(timeout=9000)

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
    context=browser.new_context(viewport={'width':1280,'height':900})
    page=context.new_page();errors=[];page.on('pageerror',lambda exc:errors.append(str(exc)))
    store={};load(page,store)
    page.locator('.nav-link[data-page=explore]').click()
    assert page.locator('.explore-page').count()==1
    assert page.locator('.atlas-category-nav button').count()>=14
    page.locator('.atlas-category-nav button[data-category=Book]').click()
    page.locator('.atlas-item').first.wait_for(timeout=7000)
    assert page.locator('.atlas-item').count()==30
    assert page.locator('img[alt="Story 1 cover"]').count()==1
    page.locator('button[data-action=explore-more]').click()
    page.get_by_text('Story 60',exact=True).wait_for(timeout=5000)
    assert page.locator('.atlas-item').count()==60
    page.locator('button[data-action=explore-view][data-view=list]').click()
    assert page.locator('.atlas-list').count()==1
    page.locator('button[data-action=explore-view][data-view=table]').click()
    assert page.locator('.atlas-table tbody tr').count()==60
    page.locator('.atlas-table button[data-action=explore-add]').first.click()
    page.get_by_text('Story 1',exact=True).wait_for()
    assert len(page.evaluate('JSON.parse(window.__state["vastbound-local-v1"]).items'))==1
    # Filtering and reordering must preserve the reference to the *original*
    # catalog record instead of saving the row's visible index.
    filt=page.locator('[data-result-filter="explore:genre"]')
    filt.fill('Story 43')
    filt.press('Tab')
    assert page.locator('.atlas-table tbody tr').count()==1
    assert page.locator('.atlas-table tbody tr').inner_text().find('Story 43')>=0
    page.locator('.atlas-table [data-action=explore-add]').click()
    saved_titles=page.evaluate('JSON.parse(window.__state["vastbound-local-v1"]).items.map(x=>x.title)')
    assert sorted(saved_titles)==['Story 1','Story 43'],saved_titles
    page.locator('.nav-link[data-page=catalog]').click()
    page.locator('#catalog-type').select_option('Movie')
    page.locator('#catalog-query').fill('Jailer')
    page.locator('#catalog-form button[type=submit]').click()
    page.get_by_role('heading',name='Jailer 2').wait_for(timeout=5000)
    assert page.get_by_role('heading',name='Jailer',exact=True).count()==1
    assert page.locator('.atlas-item').count()==2
    page.locator('[data-action=catalog-view][data-view=table]').click()
    assert page.locator('.atlas-table tbody tr').count()==2
    page.locator('[data-action=catalog-view][data-view=gallery]').click()
    page.locator('[data-action=catalog-add]').first.click()
    page.locator('.nav-link[data-page=library]').click()
    assert page.locator('.media-card').count()>=2
    assert not errors,errors
    print('PASS: Explore 60 items, 3 layouts, posters, canonical save, Jailer sequel, library sync')
    page.screenshot(path='/mnt/data/vastbound-discovery-work/atlas-explore-test.png',full_page=True)
    mobile=browser.new_context(viewport={'width':320,'height':780},is_mobile=True)
    m=mobile.new_page();load(m,{})
    m.locator('.nav-link[data-page=explore]').click()
    assert m.locator('.atlas-category-nav button').count()>=14
    bounds=m.evaluate('({scroll:document.documentElement.scrollWidth,inner:innerWidth})')
    assert bounds['scroll']<=bounds['inner']+1,bounds
    m.locator('.atlas-category-nav button[data-category=Book]').click()
    m.locator('.atlas-item').first.wait_for(timeout=6000)
    bounds=m.evaluate('({scroll:document.documentElement.scrollWidth,inner:innerWidth})')
    assert bounds['scroll']<=bounds['inner']+1,bounds
    print('PASS: Explore 320px category scrolling and poster grid without horizontal overflow')
    m.screenshot(path='/mnt/data/vastbound-discovery-work/atlas-mobile-test.png',full_page=True)
    browser.close()
