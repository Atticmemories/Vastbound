"""Failure-path, keyboard, and customization tests on the standalone browser preview."""
from pathlib import Path
from playwright.sync_api import sync_playwright
BASE=Path(__file__).resolve().parents[1]
HTML=(BASE/'Vastbound-Open-Me.html').read_text()
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
 page=browser.new_page(viewport={'width':900,'height':800})
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.evaluate('''() => {let db={};Object.defineProperty(window,'localStorage',{configurable:true,value:{setItem(k,v){db[k]=v},getItem(k){return db[k]??null},removeItem(k){delete db[k]}}});window.__store=db;}''')
 page.set_content(HTML);page.locator('.home-page').wait_for()
 # Personalization widget order with HTML drag and native keyboard fallback.
 page.locator('[data-action=edit-home]').click()
 before=page.locator('[data-drag-id]').first.get_attribute('data-drag-id')
 page.evaluate("""() => {const from=document.querySelector('[data-drag-id]');const to=document.querySelectorAll('[data-drag-id]')[2];const transfer=new DataTransfer();from.dispatchEvent(new DragEvent('dragstart',{bubbles:true,dataTransfer:transfer}));to.dispatchEvent(new DragEvent('dragover',{bubbles:true,dataTransfer:transfer,cancelable:true}));to.dispatchEvent(new DragEvent('drop',{bubbles:true,dataTransfer:transfer,cancelable:true}));}""")
 page.wait_for_timeout(150)
 print('drag order:',page.locator('[data-drag-id]').evaluate_all('(els)=>els.map(x=>x.dataset.dragId)'),flush=True)
 assert page.locator('[data-drag-id]').nth(2).get_attribute('data-drag-id')==before
 page.locator('[data-action=move-home][data-direction=up]').last.click()
 # Global search keyboard shortcut works without requiring a mouse.
 page.keyboard.press('Escape')
 page.keyboard.press('/')
 assert page.evaluate('document.activeElement.id')=='global-search'
 # Input sanitization: markup should remain literal text, not run as executable content.
 page.locator('.nav-link[data-page=library]').click();page.locator('[data-action=add]').first.click()
 form=page.locator('#media-form')
 form.locator('[name=title]').fill('<img src=x onerror=alert(1)>')
 form.locator('[name=rating]').fill('11')
 form.locator('[type=submit]').click()
 assert 'Rating must be between' in page.locator('#form-error').inner_text()
 form.locator('[name=rating]').fill('8.8')
 form.locator('[type=submit]').click()
 page.locator('#media-dialog').wait_for(state='hidden')
 assert page.locator('#page-content img').count()==0
 # Corrupt storage or failed saves may never be falsely acknowledged.
 page.evaluate('''() => {const previous=localStorage.setItem;localStorage.setItem=()=>{throw new Error('TEST: quota full')};}''')
 page.locator('.nav-link[data-page=library]').click();page.locator('[data-action=add]').first.click()
 form=page.locator('#media-form')
 form.locator('[name=title]').fill('Must not save')
 form.locator('[type=submit]').click()
 page.get_by_text('Save not completed:',exact=False).wait_for()
 assert page.locator('#media-dialog').is_visible()
 assert 'Must not save' not in page.locator('#page-content').inner_text()
 assert not errors, errors
 print('PASS: drag layout, keyboard search, XSS escaping, validation, quota failure without false save')
 browser.close()
