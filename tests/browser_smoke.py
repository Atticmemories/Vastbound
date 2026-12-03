from playwright.sync_api import sync_playwright
from pathlib import Path
import json
ROOT=Path(__file__).resolve().parents[1]
HTML=(ROOT/'Vastbound-Open-Me.html').read_text()
def load(page,stored=None):
 page.evaluate('''(state) => { const store=state||{}; Object.defineProperty(window,'localStorage',{configurable:true,value:{setItem(k,v){store[k]=v},getItem(k){return store[k]??null},removeItem(k){delete store[k]},get length(){return Object.keys(store).length}}}); window.__store=store; }''',stored)
 page.set_content(HTML,wait_until='load')
 page.locator('.home-page').wait_for(timeout=7000)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 ctx=b.new_context(viewport={'width':1440,'height':960},accept_downloads=True)
 page=ctx.new_page(); errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 load(page)
 assert 'Vastbound' in page.title(),page.title()
 assert page.get_by_text('Every universe begins with a single story.').count()==1
 assert page.locator('[data-page="vault"].nav-link').count()==1
 page.locator('.nav-link[data-page=library]').click();page.locator('[data-action=add]').first.click()
 assert page.get_by_role('dialog').count()==1
 page.locator('#media-form input[name="title"]').fill('The Long Journey')
 page.locator('#media-form select[name="type"]').select_option('Game')
 page.locator('#media-form select[name="status"]').select_option('In progress')
 page.locator('#media-form input[name="shelves"]').fill('Comfort, Sunday')
 page.locator('#media-form input[name="tags"]').fill('Open world, Cozy')
 page.locator('#media-form input[name="favorite"]').check()
 page.locator('#media-form input[name="progressCurrent"]').fill('8')
 page.locator('#media-form input[name="progressTotal"]').fill('20')
 page.locator('#media-form select[name="progressUnit"]').select_option('hours')
 page.locator('#media-form button[type="submit"]').click()
 assert page.get_by_text('The Long Journey',exact=True).count()>=1
 page.locator('[data-page="library"].nav-link').click()
 assert page.get_by_text('The Long Journey').count()>=1
 assert page.get_by_text('40% progress').count()==0 # only list
 page.get_by_role('button',name='☷ List').click()
 assert page.get_by_text('40% progress').count()==1
 page.locator('[data-page="shelves"].nav-link').click()
 assert page.get_by_role('heading',name='Comfort').count()==1
 assert page.get_by_role('heading',name='Sunday').count()==1
 page.locator('[data-action="open-shelf"][data-id="Comfort"]').click()
 assert 'The Long Journey' in page.locator('#page-content').inner_text()
 page.locator('[data-page="library"].nav-link').click()
 page.locator('[data-action="session"]').first.click()
 page.locator('#session-form input[name="minutes"]').fill('90')
 page.locator('#session-form button[type="submit"]').click()
 page.locator('[data-page="insights"].nav-link').click()
 assert page.get_by_text('1h 30m').count()>=1
 assert page.get_by_text('The Taste Observatory').count()==1
 assert page.locator('.atlas-rating-grid').count()==1
 page.locator('[data-page="vault"].nav-link').click()
 assert page.locator('.award').count()==21
 page.locator('[data-page="studio"].nav-link').click()
 page.locator('[data-theme="paper"]').click()
 assert page.locator('body').get_attribute('data-theme')=='paper'
 page.locator('[data-setting="posterSize"]').select_option('large')
 assert page.locator('body').get_attribute('data-poster')=='large'
 page.locator('[data-setting="accent"]').fill('#e67a40')
 assert page.locator('body').evaluate('(el)=>el.style.getPropertyValue("--accent")')=='#e67a40'
 assert page.evaluate('localStorage.getItem("vastbound-local-v1")') is not None
 persisted=page.evaluate('window.__store')
 page.close()
 page=ctx.new_page(); page.on('pageerror',lambda e:errors.append(str(e))); load(page,persisted)
 assert page.locator('body').get_attribute('data-theme')=='paper'
 page.locator('[data-page="library"].nav-link').click()
 assert page.get_by_text('The Long Journey').count()>=1
 page.locator('[data-action="edit"]').first.click()
 assert page.locator('#media-form input[name="favorite"]').is_checked()
 assert page.locator('#media-form input[name="progressCurrent"]').input_value()=='8'
 page.locator('[data-close="media-dialog"]').first.click()
 # Screenshot with sample (not passed as actual user data).
 page.locator('[data-page="studio"].nav-link').click()
 # separate preview context below
 print('Desktop errors:',errors)
 assert not errors, errors
 # Separate demo preview on fresh page, does not mutate actual user profile in delivered html.
 ctx2=b.new_context(viewport={'width':1440,'height':960})
 demo=ctx2.new_page(); load(demo)
 demo.locator('[data-page="studio"].nav-link').click()
 demo.once('dialog',lambda d:d.accept())
 demo.locator('[data-action="reset-demo"]').click()
 demo.locator('[data-page="home"].nav-link').click()
 demo.wait_for_timeout(3700)
 demo.screenshot(path=str(ROOT/'screenshot-vastbound-desktop.png'),full_page=True)
 demo.locator('[data-page="library"].nav-link').click()
 demo.screenshot(path=str(ROOT/'screenshot-vastbound-library.png'),full_page=True)
 demo.locator('[data-page="insights"].nav-link').click()
 demo.screenshot(path=str(ROOT/'screenshot-vastbound-insights.png'),full_page=True)
 mobile=b.new_context(viewport={'width':390,'height':844},is_mobile=True,device_scale_factor=1)
 m=mobile.new_page();load(m)
 m.locator('[data-page="studio"].nav-link').click()
 m.once('dialog',lambda d:d.accept())
 m.locator('[data-action="reset-demo"]').click()
 m.locator('[data-page="home"].nav-link').click()
 m.wait_for_timeout(3700)
 m.screenshot(path=str(ROOT/'screenshot-vastbound-mobile.png'),full_page=True)
 print('Mobile width:',m.evaluate('document.documentElement.scrollWidth'), 'viewport',m.evaluate('window.innerWidth'))
 assert m.evaluate('document.documentElement.scrollWidth')<=m.evaluate('window.innerWidth')+1
 assert len(errors)==0
 print('PASS: browser UI smoke test, persistence, shelves, favorites, progress, session stats, appearance, responsive layout.')
 b.close()
