"""Controlled browser contract: no real RAWG key, real browser UI wiring."""
from pathlib import Path
from playwright.sync_api import sync_playwright
HTML=(Path(__file__).resolve().parents[1]/'Vastbound-Open-Me.html').read_text()
HTML=HTML.replace('<html lang="en">','<html lang="en" data-game-gateway="/api/catalog/games">',1)
SETUP="""(state)=>{
 Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>state[k]??null,setItem(k,v){state[k]=v},removeItem(k){delete state[k]},key:i=>Object.keys(state)[i]||null,get length(){return Object.keys(state).length}}});
 window.__store=state;window.__requests=[];
 window.fetch=async(url)=>{window.__requests.push(String(url));if(!String(url).startsWith('/api/catalog/games?'))throw Error('Wrong provider request: '+url);
 return {ok:true,status:200,json:async()=>({count:31,next:true,results:[{id:85,slug:'outer-wilds',name:'Outer Wilds',released:'2019-05-28',background_image:'https://media.rawg.io/media/games/my-cover.jpg',genres:[{name:'Adventure'}],platforms:[{platform:{name:'PC'}},{platform:{name:'PS5'}}]}]})};};
}"""
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 page=browser.new_page(viewport={'width':1160,'height':900});errors=[]
 page.on('pageerror',lambda e: errors.append(str(e)))
 page.evaluate(SETUP,{})
 page.set_content(HTML,wait_until='load');page.locator('.home-page').wait_for(timeout=9000)
 page.locator('.nav-link[data-page=catalog]').click()
 page.locator('#catalog-type').select_option('Game')
 page.locator('#catalog-query').fill('Outer Wilds')
 page.locator('#catalog-form button[type=submit]').click()
 page.get_by_role('heading',name='Outer Wilds').wait_for(timeout=6000)
 assert page.locator('.atlas-results .atlas-poster img').count()==1
 page.locator('[data-action=catalog-details]').first.click()
 page.get_by_text('PC, PS5').first.wait_for()
 page.locator('[data-action=close-atlas]').click()
 page.locator('[data-action=catalog-add]').first.click()
 page.locator('.nav-link[data-page=library]').click()
 assert page.locator('.saved-cover-art').count()==1
 assert page.locator('a[href="https://rawg.io/games/outer-wilds"]').count()>=1
 saved=page.evaluate('JSON.parse(window.__store["vastbound-local-v1"]).items[0]')
 assert saved['source']['provider']=='rawg' and saved['source']['poster'].startswith('https://media.rawg.io')
 assert saved['source']['platforms']=='PC, PS5'
 assert all('key=' not in r for r in page.evaluate('window.__requests'))
 page.locator('.nav-link[data-page=studio]').click()
 assert page.locator('.identity-preview img').count()==1
 assert page.locator('.identity-preview img').get_attribute('src').startswith('data:image/webp;base64,')
 assert not errors,errors
 print('PASS: browser game gateway search, source-credit link, artwork persistence, detail platforms and approved crest')
 mobile=browser.new_page(viewport={'width':320,'height':720})
 mobile.evaluate(SETUP,{})
 mobile.set_content(HTML,wait_until='load');mobile.locator('.home-page').wait_for(timeout=9000)
 mobile.locator('.nav-link[data-page=studio]').click()
 box=mobile.evaluate('({actual:document.documentElement.scrollWidth,viewport:window.innerWidth})')
 assert box['actual']<=box['viewport']+1,box
 print('PASS: 320px Appearance Studio brand preview without overflow')
 browser.close()
