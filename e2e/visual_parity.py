"""Compare React with the original templates using the same fixture database/session."""
import json,os,re,shutil
from uuid import uuid4
from pathlib import Path
from PIL import Image,ImageChops
from playwright.sync_api import sync_playwright
BASE=os.environ['PORTAL_BASE_URL']
OUT=Path(os.environ.get('PORTAL_ARTIFACTS','/tmp/original-ui-parity'));OUT.mkdir(parents=True,exist_ok=True)
results=[]
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or shutil.which('chromium'),headless=True,args=['--no-sandbox'])
 context=browser.new_context(viewport={'width':1440,'height':1000})
 def auth(name=None):
  if name:
   csrf=context.request.get(BASE+'/api/portal/v1/session/').json()['csrf']
   r=context.request.post(BASE+'/api/portal/v1/auth/login/',data={'username':name,'password':'Browser-test-password-2026'},headers={'X-CSRFToken':csrf})
   assert r.status==200,r.text()
 def shot(url,path):
  page=context.new_page();page.goto(BASE+url);page.wait_for_load_state('networkidle')
  page.locator('input:focus').evaluate_all('es=>es.forEach(e=>e.blur())')
  page.wait_for_timeout(200)
  page.screenshot(path=str(path),full_page=True)
  boxes=page.locator('.topbar,.sidebar-brand,.sidebar-bottom,.auth-hero,.auth-hero-content,h1,.stats,.direct-issue,.panel,.product-grid,.workspace-footer').evaluate_all('es=>es.map(e=>{const r=e.getBoundingClientRect();return {tag:e.tagName,cls:e.className,x:r.x,y:r.y,w:r.width,h:r.height,text:(e.innerText||" ").slice(0,100)}})')
  page.close();return boxes
 cases=[('login','/legacy/accounts/login/','/accounts/login/',None),('staff-signup','/legacy/accounts/signup/','/accounts/signup/',None),('requester-signup','/legacy/accounts/requester/signup/','/accounts/requester/signup/',None),('signup-submitted','/legacy/accounts/signup/submitted/','/accounts/signup/submitted/',None),('admin','/legacy/accounts/superadmin/','/accounts/superadmin/','admin@example.test'),('inventory','/legacy/','/','cse_staff'),('receive','/legacy/stock/receive/','/stock/receive/','cse_staff'),('issue','/legacy/issue/','/issue/','cse_staff'),('repair','/legacy/maintenance/','/maintenance/','cse_staff'),('returns','/legacy/return/','/return/','cse_staff'),('history','/legacy/history/','/history/','cse_staff'),('catalog','/legacy/catalog/','/catalog/','cse_staff'),('item-editor','/legacy/catalog/component/1/','/catalog/component/1/','cse_staff'),('item-detail','/legacy/stock/1/','/stock/1/','cse_staff'),('labels','/legacy/labels/?ids=1','/labels/?ids=1','cse_staff'),('staff-requests','/legacy/requests/','/requests/','cse_staff'),('requester','/legacy/requester/','/requester/','student@example.test'),('cart','/legacy/requester/cart/','/requester/cart/','student@example.test'),('requests','/legacy/requester/requests/','/requester/requests/','student@example.test'),('new-request','/legacy/requester/request/new/','/requester/request/new/','student@example.test')]
 # Seed realistic cart/request states through the same REST API.
 auth('student@example.test')
 csrf=context.request.get(BASE+'/api/portal/v1/session/').json()['csrf']
 headers={'X-CSRFToken':csrf}
 for component in (1,3):
  response=context.request.post(BASE+'/api/portal/v1/cart/',data={'token':str(uuid4()),'component':component,'quantity':2},headers=headers)
  assert response.status==201,response.text()
 response=context.request.post(BASE+'/api/portal/v1/requests/',data={'token':str(uuid4()),'lines':[{'component':1,'quantity':3},{'component':3,'quantity':2}]},headers=headers)
 assert response.status==201,response.text()
 context.close();context=browser.new_context(viewport={'width':1440,'height':1000})
 current=None
 for width in (1440,390):
  for name,old,new,user in cases:
   context.close();context=browser.new_context(viewport={'width':width,'height':1000});auth(user)
   context.set_default_timeout(10000)
   oldpath=OUT/f'{name}-{width}-original.png';newpath=OUT/f'{name}-{width}-react.png'
   ob=shot(old,oldpath);nb=shot(new,newpath)
   oi=Image.open(oldpath).convert('RGB');ni=Image.open(newpath).convert('RGB')
   canvas=(max(oi.width,ni.width),max(oi.height,ni.height));a=Image.new('RGB',canvas,'white');b=Image.new('RGB',canvas,'white');a.paste(oi,(0,0));b.paste(ni,(0,0));diff=ImageChops.difference(a,b)
   changed=sum(1 for r,g,b in (diff.get_flattened_data() if hasattr(diff,"get_flattened_data") else diff.getdata()) if max(r,g,b)>16);ratio=changed/(canvas[0]*canvas[1])
   entry={'page':name,'width':width,'original_size':oi.size,'react_size':ni.size,'different_pixels':round(ratio,5),'original_boxes':ob,'react_boxes':nb}
   results.append(entry);print(name,width,'difference',round(ratio,4),'heights',oi.height,ni.height,flush=True)
   diff.save(OUT/f'{name}-{width}-diff.png')
 context.close();browser.close()
(OUT/'results.json').write_text(json.dumps(results,indent=2))

assert len(results)==40
assert all(r['original_size']==r['react_size'] for r in results), 'Page dimensions changed'
assert all(r['different_pixels']<0.005 for r in results), 'Visual difference exceeds 0.5%'
print('PASS: 40 original/React desktop and mobile visual comparisons',flush=True)
