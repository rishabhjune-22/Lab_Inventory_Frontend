"""Run the complete browser workflow against a fresh, disposable SQLite pilot."""
import os
from pathlib import Path
import socket
import subprocess
import sys
import tempfile
import time
from urllib.request import urlopen
from urllib.parse import urlparse

frontend_root=Path(__file__).resolve().parents[1]
workspace=frontend_root.parent
root=Path(os.environ.get("PORTAL_BACKEND_DIR", str(workspace if (workspace/"manage.py").exists() else workspace/"Lab_Inventory_Backend")))
if not (frontend_root/'dist/index.html').exists():
    raise SystemExit('Run corepack pnpm --dir frontend build first.')
artifacts=Path(os.environ.get('PORTAL_ARTIFACTS','/tmp/rest-portal-browser'))
artifacts.mkdir(parents=True,exist_ok=True)
with tempfile.TemporaryDirectory(prefix='portal-e2e-') as folder:
    with socket.socket() as listener:
        listener.bind(('127.0.0.1',0));port=listener.getsockname()[1]
    env={**os.environ,'PORTAL_E2E':'1','DJANGO_DB_ENGINE':'sqlite3','DATABASE_URL':'','DJANGO_DB_PATH':str(Path(folder)/'browser.sqlite3'),
         'DJANGO_ALLOWED_HOSTS':'localhost,127.0.0.1','DJANGO_CSRF_TRUSTED_ORIGINS':'','DJANGO_DEBUG':'1','DJANGO_USE_WHITENOISE':'0',
         'DJANGO_SECRET_KEY':'isolated-browser-test-key','PORTAL_BASE_URL':f'http://127.0.0.1:{port}','PORTAL_FRONTEND_URL':'','PORTAL_FRONTEND_DIST':str(frontend_root/'dist')}
    database_url=os.environ.get('PORTAL_E2E_DATABASE_URL','')
    if database_url:
        parsed=urlparse(database_url)
        if parsed.scheme not in ('postgres','postgresql') or '_browser' not in parsed.path:
            raise SystemExit('PostgreSQL browser testing requires a disposable *_browser database URL.')
        env.update(DATABASE_URL=database_url,DJANGO_DB_ENGINE='postgresql')
    production=os.environ.get('PORTAL_E2E_PRODUCTION')=='1'
    if production:
        env.update(DJANGO_DEBUG='0',DJANGO_USE_WHITENOISE='1')
        subprocess.run([sys.executable,'manage.py','collectstatic','--noinput'],cwd=root,env=env,check=True,stdout=subprocess.DEVNULL)
    subprocess.run([sys.executable,'manage.py','migrate','--noinput'],cwd=root,env=env,check=True,stdout=subprocess.DEVNULL)
    subprocess.run([sys.executable,'manage.py','shell'],cwd=root,env=env,input=(frontend_root/'e2e/fixtures.py').read_text(),text=True,check=True)
    with (artifacts/'server.log').open('w') as log:
        command=([sys.executable,'-m','gunicorn','lab.wsgi:application','--bind',f'127.0.0.1:{port}','--workers','2'] if production else [sys.executable,'manage.py','runserver',f'127.0.0.1:{port}','--noreload'])
        server=subprocess.Popen(command,cwd=root,env=env,stdout=log,stderr=log)
        try:
            for attempt in range(100):
                try:
                    with urlopen(env['PORTAL_BASE_URL']+'/api/portal/v1/session/',timeout=1):break
                except OSError:
                    if server.poll() is not None:raise RuntimeError('Test server failed. See server.log.')
                    time.sleep(.1)
            else:raise RuntimeError('Test server did not become ready.')
            browser_script=os.environ.get('PORTAL_BROWSER_SCRIPT','portal_browser.py')
            script_path=Path(browser_script) if Path(browser_script).is_absolute() else frontend_root/'e2e'/Path(browser_script).name
            subprocess.run([sys.executable,str(script_path)],cwd=root,env=env,check=True)
        finally:
            server.terminate()
            try:server.wait(timeout=5)
            except subprocess.TimeoutExpired:server.kill();server.wait()
