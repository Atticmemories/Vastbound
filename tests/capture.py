from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
HTML=(ROOT/'Vastbound-Open-Me.html').read_text()
def load(page):
 page.evaluate('''() => { let s={}; Object.defineProperty(window,'localStorage',{configurable:true,value:{setItem(k,v){s[k]=v},getItem(k){return s[k]??null},removeItem(k){delete s[k]}}}); }''')
 page.set_content(HTML,wait_until='load');page.locator('.home-page').wait_for()
 page.locator('[data-page=studio].nav-link').click()
 page.once('dialog',lambda d:d.accept())
 page.locator('[data-action=reset-demo]').click()
 page.get_by_text('Sample library restored.').wait_for()
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
 page=browser.new_page(viewport={'width':1440,'height':900},device_scale_factor=1)
 load(page)
 page.locator('[data-page=home].nav-link').click();page.screenshot(path=str(ROOT/'screenshot-0.5-overview.png'),full_page=True)
 page.locator('[data-page=library].nav-link').click();page.screenshot(path=str(ROOT/'screenshot-0.5-library.png'),full_page=True)
 page.locator('[data-page=insights].nav-link').click();page.screenshot(path=str(ROOT/'screenshot-0.5-insights.png'),full_page=True)
 page.locator('[data-page=studio].nav-link').click();page.screenshot(path=str(ROOT/'screenshot-0.5-studio.png'),full_page=True)
 phone=browser.new_page(viewport={'width':390,'height':844},device_scale_factor=1,is_mobile=True)
 load(phone);phone.locator('[data-page=home].nav-link').click();phone.screenshot(path=str(ROOT/'screenshot-0.5-mobile.png'),full_page=True)
 print('Screenshots captured; mobile width:',phone.evaluate('document.documentElement.scrollWidth'))
 browser.close()
