# Test data only. Run against an explicitly isolated database.
import os
from django.conf import settings
if os.environ.get('PORTAL_E2E') != '1' or ('_browser' not in str(settings.DATABASES['default']['NAME']) and '/tmp/portal-e2e-' not in str(settings.DATABASES['default']['NAME'])):
    raise RuntimeError('Browser fixtures require PORTAL_E2E=1 and a disposable *_browser or /tmp/portal-e2e-* database.')
from uuid import uuid4
from django.contrib.auth import get_user_model
from inventory.models import Department, Component
from inventory.test_support import make_staff
from inventory.quantity import receive
from inventory.services import save_catalog
from accounts.models import AcademicBranch, Course, Specialization
from accounts.services import submit_signup, submit_requester_signup, review_signup
pw='Browser-test-password-2026'
admin=get_user_model().objects.create_superuser('admin@example.test',email='admin@example.test',password=pw)
cse=Department.objects.create(code='CSE',name='Computer Science and Engineering')
me=Department.objects.create(code='ME',name='Mechanical Engineering')
staff=make_staff('cse_staff',pw,cse);other=make_staff('me_staff',pw,me)
receive(staff,uuid4(),'Red LED',100);receive(staff,uuid4(),'Keyboard',3,unit='units');receive(other,uuid4(),'Red LED',50)
save_catalog(admin,uuid4(),Component(name='Out of stock battery',department=cse))
b=AcademicBranch.objects.create(name='Computer Science',department=cse);mb=AcademicBranch.objects.create(name='Mechanical',department=me)
c=Course.objects.create(name='B.Tech');c.branches.set([b,mb]);mc=Course.objects.create(name='M.Tech');mc.branches.add(b)
Specialization.objects.create(name='Artificial Intelligence',course=c,academic_branch=b)
Specialization.objects.create(name='Thermal Engineering',course=c,academic_branch=mb)
submit_requester_signup('Demo Student','ROLL100',b,'student@example.test',c,pw)
submit_signup('Pending Staff','pending@example.test',cse,'Assistant',pw)
p=submit_signup('Rejected Staff','rejected@example.test',cse,'Assistant',pw);review_signup(admin,p.pk,'reject','Historical rejection preserved')
print('Isolated browser fixtures created.')
