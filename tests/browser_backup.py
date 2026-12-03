"""UI backup integrity and restore checks in restricted controlled-origin browser.
Does not certify real hosted IndexedDB or end-to-end off-device backup durability."""
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright
import json
ROOT=Path(__file__).resolve().parents[1]
HTML=(ROOT/'Vastbound-Open-Me.html').read_text()
def load(page):
 page.evaluate('''() => {let storage={};Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>storage[k]??null,setItem:(k,v)=>storage[k]=v,removeItem:k=>delete storage[k]}});window.__storage=storage}''')
 page.set_content(HTML,wait_until='load')
 page.locator('.home-page').wait_for()
with sync_playwright() as p, TemporaryDirectory() as temp:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 ctx=browser.new_context(viewport={'width':1200,'height':900},accept_downloads=True)
 page=ctx.new_page();errors=[];page.on('pageerror',lambda err:errors.append(str(err)))
 load(page)
 page.locator('.nav-link[data-page=library]').click();page.locator('[data-action=add]').first.click()
 page.locator('#media-form [name=title]').fill('Proof of Recovery 🌌')
 page.locator('#media-form [name=note]').fill('Private text should be faithfully restored')
 page.locator('#media-form [type=submit]').click()
 page.locator('#media-dialog').wait_for(state='hidden')
 page.locator('[data-page=studio].nav-link').click()
 with page.expect_download() as trigger:
  page.locator('[data-action=export-json]').click()
 download=trigger.value; backup_path=Path(temp)/'vastbound-backup.json'; download.save_as(backup_path)
 original=json.loads(backup_path.read_text())
 assert original['kind']=='vastbound-full-backup'
 assert original['summary']['titles']==1
 assert len(original['integrity']['digest'])==64
 with page.expect_file_chooser() as file_chooser:
  page.locator('[data-action=verify-backup]').click()
 file_chooser.value.set_files(str(backup_path))
 page.get_by_text('Backup check passed:',exact=False).wait_for(timeout=10000)
 # A damaged download is rejected without touching the collection.
 original['payload']['items'][0]['note']='Damaged'
 damaged=Path(temp)/'damaged.json';damaged.write_text(json.dumps(original))
 with page.expect_file_chooser() as chooser:
  page.locator('[data-action=verify-backup]').click()
 chooser.value.set_files(str(damaged))
 page.get_by_text('integrity check failed',exact=False).wait_for(timeout=10000)
 state=json.loads(page.evaluate('window.__storage["vastbound-local-v1"]'))
 assert state['items'][0]['note']=='Private text should be faithfully restored'
 # Verify a real restore from an exported file into an empty collection.
 page.once('dialog',lambda d:d.accept())
 page.locator('[data-action=wipe]').click()
 assert len(json.loads(page.evaluate('window.__storage["vastbound-local-v1"]'))['items'])==0
 with page.expect_file_chooser() as chooser:
  page.locator('[data-action=import]').click()
 page.once('dialog',lambda d:d.accept())
 chooser.value.set_files(str(backup_path))
 page.get_by_text('Backup restored.',exact=False).wait_for(timeout=10000)
 new=json.loads(page.evaluate('window.__storage["vastbound-local-v1"]'))
 assert new['items'][0]['note']=='Private text should be faithfully restored'
 assert not errors,errors
 print('PASS: Chromium UI export, downloaded-file checksum verification, corrupted-file rejection, no mutation on failure, wipe+restore drill')
 browser.close()
