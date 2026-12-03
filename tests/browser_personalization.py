"""Browser regression of user-managed recommendations, automation, backup reminder, and mobile layout.
Controlled localStorage origin only: cannot certify hosted IndexedDB or background scheduling."""
from pathlib import Path
from playwright.sync_api import sync_playwright
HTML=(Path(__file__).resolve().parents[1]/'Vastbound-Open-Me.html').read_text()
def load(page,store):
 page.evaluate("""(storage) => {Object.defineProperty(window,'localStorage',{configurable:true,value:{setItem(k,v){storage[k]=v},getItem(k){return storage[k]??null},removeItem(k){delete storage[k]}}});window.__store=storage;}""",store)
 page.set_content(HTML,wait_until='load')
 page.locator('.home-page').wait_for(timeout=10000)
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 ctx=browser.new_context(viewport={'width':1280,'height':900})
 page=ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 store={};load(page,store)
 page.locator('[data-page=studio].nav-link').click()
 page.locator('[data-setting=discoveryMode]').select_option('off')
 page.locator('[data-page=home].nav-link').click()
 assert page.get_by_text('Discovery is off').count()>=1
 page.locator('[data-page=studio].nav-link').click()
 page.locator('[data-setting=discoveryMode]').select_option('balanced')
 page.locator('[data-setting=likedGenres]').fill('Fantasy, Mystery')
 page.locator('[data-setting=likedGenres]').press('Tab')
 page.locator('[data-setting=mutedGenres]').fill('Science fiction')
 page.locator('[data-setting=mutedGenres]').press('Tab')
 page.locator('[data-setting=backupReminderDays]').select_option('7')
 assert page.locator('.backup-due').count()>=1
 form=page.locator('#automation-form')
 form.locator('[name=trigger]').select_option('added')
 form.locator('[name=action]').select_option('favorite')
 form.locator('[type=submit]').click()
 page.get_by_text('Disabled rule created.').wait_for(timeout=8000)
 rule=page.locator('.rule-row').first
 assert 'Disabled' in rule.inner_text()
 rule.locator('[data-action=toggle-rule]').click()
 page.locator('.rule-row [data-action=toggle-rule][aria-pressed=true]').wait_for()
 page.locator('.nav-link[data-page=library]').click();page.locator('[data-action=add]').first.click()
 form=page.locator('#media-form')
 form.locator('[name=title]').fill('My own marvelous collection')
 form.locator('[name=type]').select_option('Book')
 form.locator('[type=submit]').click()
 page.locator('#media-dialog').wait_for(state='hidden')
 page.locator('[data-page=library].nav-link').click()
 assert page.get_by_text('My own marvelous collection').count()>=1
 data=page.evaluate('JSON.parse(window.__store["vastbound-local-v1"])')
 assert data['items'][0]['favorite'] is True,data['items'][0]
 assert data['settings']['automationRules'][0]['enabled'] is True
 assert data['settings']['likedGenres']=='Fantasy, Mystery'
 assert data['settings']['mutedGenres']=='Science fiction'
 assert data['settings']['backupReminderDays']==7
 # Preset preference survives reload in compatibility mode.
 store=page.evaluate("window.__store");page.close();page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
 load(page,store);page.locator('[data-page=studio].nav-link').click()
 assert page.locator('[data-setting=discoveryMode]').input_value()=='balanced'
 assert page.locator('.rule-row [data-action=toggle-rule][aria-pressed=true]').count()==1
 assert errors==[],errors
 for width in (390,320):
  mobile=browser.new_context(viewport={'width':width,'height':850},is_mobile=True,device_scale_factor=1)
  mp=mobile.new_page();load(mp,{})
  mp.locator('[data-page=studio].nav-link').click()
  assert mp.evaluate('document.documentElement.scrollWidth')<=width+1,(width,mp.evaluate('document.documentElement.scrollWidth'))
  mobile.close()
 print('PASS: personalization opt-out, genre controls, disabled-by-default rule, rule activation, cross-view favorite, backup reminder, reload and 320/390px layout')
 browser.close()
