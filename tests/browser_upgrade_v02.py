"""v0.2 legacy browser-key migration in the standalone compatibility harness.
Does not certify origin-specific IndexedDB migrations or cross-device storage."""
from pathlib import Path
import json
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
html=(root/'Universe-Lab-v0.2-Open-Me.html').read_text()
legacy={
 'version':1,
 'items':[{'id':'v02-book-1','title':'The Legacy Journey','type':'Book','status':'In progress','genre':'Fantasy','rating':9.5,'progress':25,'note':'Keep this private note','releaseDate':'2022-01-01','addedAt':'2024-01-01T10:00:00.000Z','updatedAt':'2024-01-01T10:00:00.000Z'}],
 'events':[{'id':'v02-added-1','itemId':'v02-book-1','action':'added','at':'2024-01-01T10:00:00.000Z'},
           {'id':'v02-session-1','itemId':'v02-book-1','action':'session','at':'2024-01-02T10:00:00.000Z','minutes':95}],
 'settings':{'theme':'forest','tone':'reflective','density':'compact','accent':'#ad9bf2','homeOrder':['continue','for-you','recent'],'homeHidden':[],'homeCards':3,'homeFocus':'Book','homeHeroSize':'compact','demo':False}
}
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
 page=browser.new_page(viewport={'width':1280,'height':800})
 errors=[];page.on('pageerror',lambda error: errors.append(str(error)))
 page.evaluate('''(data)=>{let s={'universe-lab-local-v1':JSON.stringify(data)};Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>s[k]??null,setItem:(k,v)=>s[k]=v,removeItem:k=>delete s[k]}});window.__legacy=s;}''', legacy)
 page.set_content(html,wait_until='load')
 page.locator('.home-page').wait_for(timeout=15000)
 page.locator('[data-page="library"].nav-link').click()
 assert page.get_by_text('The Legacy Journey').count()>=1,'legacy title should appear'
 assert page.get_by_text('Keep this private note').count()==0,'private note stays in edit form'
 page.locator('[data-action="edit"]').first.click()
 assert page.locator('#media-form [name=rating]').input_value()=='9.5'
 assert page.locator('#media-form [name=note]').input_value()=='Keep this private note'
 page.locator('[data-close="media-dialog"]').first.click()
 page.locator('[data-page="insights"].nav-link').click()
 assert page.get_by_text('1h 35m',exact=False).count()>=1,'logged session total retained'
 page.locator('[data-page="library"].nav-link').click()
 page.locator('[data-action="favorite"]').first.click()
 saved=page.evaluate('JSON.parse(window.__legacy["vastbound-local-v1"])')
 assert saved['items'][0]['favorite'] is True
 assert saved['items'][0]['rating']==9.5
 assert saved['items'][0]['note']=='Keep this private note'
 assert any(e['action']=='session' and e['minutes']==95 for e in saved['events'])
 assert not errors, errors
 browser.close()
 print('PASS: patched legacy filename reads v0.2 key; preserves title, note, rating, logged time and writes updated canonical record')
