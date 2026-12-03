"""Verify large collection display is bounded and page controls survive filtering and view changes."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import json
html=(Path(__file__).resolve().parents[1]/'Vastbound-Open-Me.html').read_text()
items=[{'id':f'load-{i:03d}','title':f'Bulk title {i:03d}','type':'Book','status':'Planning','rating':None,'genre':'Story','note':'','addedAt':'2025-01-01T00:00:00.000Z','updatedAt':'2025-01-01T00:00:00.000Z'} for i in range(135)]
state={'version':1,'items':items,'events':[],'settings':{}}
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 page=browser.new_page(viewport={'width':1100,'height':850});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.evaluate("""(s)=>{const storage={'vastbound-local-v1':JSON.stringify(s)};Object.defineProperty(window,'localStorage',{configurable:true,value:{setItem(k,v){storage[k]=v},getItem(k){return storage[k]??null}}});}""",state)
 page.set_content(html);page.locator('.home-page').wait_for(timeout=8000);page.locator('[data-page=library].nav-link').click()
 assert page.locator('.media-card').count()==48
 assert page.get_by_text('Page 1 of 3').count()==1
 assert page.locator('[data-action=select-visible]').count()==0
 page.locator('[data-action=library-page][data-page-step="1"]').click()
 assert page.get_by_text('Page 2 of 3').count()==1
 assert page.locator('.media-card').count()==48
 assert page.get_by_text('Bulk title 000').count()==0
 page.locator('[data-action=toggle-bulk]').click()
 page.locator('[data-action=select-visible]').click()
 assert page.get_by_text('48 selected').count()==1
 page.locator('[data-action=library-page][data-page-step="1"]').click()
 assert page.locator('.media-card').count()==39
 page.locator('[data-action=view][data-view=table]').click()
 assert page.locator('.library-table tbody tr').count()==100
 assert page.get_by_text('Page 1 of 2').count()==1
 page.locator('[data-setting-ui=sortBy]').select_option('title')
 assert page.locator('.library-table tbody tr').count()==100
 page.locator('#global-search').fill('Bulk title 000')
 assert page.locator('.library-table tbody tr').count()==1
 assert page.locator('.library-pagination').count()==0
 assert errors==[],errors
 print('PASS: 135-item pagination, bounded DOM, cross-page selection, table paging, sorting, search and zero browser exceptions')
 browser.close()
