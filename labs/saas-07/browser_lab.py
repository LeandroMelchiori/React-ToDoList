"""Servidor de archivos acotado y adaptador real de SAAS-04."""
import os
import json
import subprocess
import sys
from pathlib import Path
from threading import Thread
from unittest.mock import patch

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'saas-04'))
import run as postgres_lab
from adapter import Handler, Problem
from planning import Planner


class BrowserHandler(Handler):
    def dispatch(self):
        if self.path == '/blocks':
            raise Problem(404)
        if self.command != 'POST' or self.path not in ('/suggest','/confirm'):
            return super().dispatch()
        length = int(self.headers.get('Content-Length', '0'))
        if not 1 <= length <= 4096:
            raise Problem(422)
        data = json.loads(self.rfile.read(length))
        if not isinstance(data, dict):
            raise Problem(422)
        scheme, _, token = self.headers.get('Authorization','').partition(' ')
        self.reply(200, self.server.plan(token if scheme == 'Bearer' else '', self.path, data))

    def do_GET(self):
        assets = {'/': ('index.html', 'text/html; charset=utf-8'),
                  '/style.css': ('style.css', 'text/css'), '/app.js': ('app.js', 'text/javascript')}
        asset = assets.get(self.path)
        if not asset:
            return super().do_GET()
        directory = HERE.parent / 'saas-05' if self.path == '/style.css' else HERE
        content = (directory / asset[0]).read_bytes()
        self.send_response(200)
        self.send_header('Content-Type', asset[1])
        self.send_header('Content-Length', str(len(content)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(content)


def browser_test(connection):
    server = Planner(connection)
    server.RequestHandlerClass = BrowserHandler
    thread = Thread(target=server.serve_forever)
    thread.start()
    try:
        config = {'url': f'http://127.0.0.1:{server.server_port}',
                  'tokens': [server.issue_fixture(role) for role in ('ana', 'ana', 'bruno', 'bruno')]}
        subprocess.run(['node', str(HERE / 'verificar.cjs')], input=json.dumps(config),
                       text=True, check=True, timeout=None if os.environ.get("DEMO") == "1" else 120)
    finally:
        server.shutdown()
        thread.join()
        server.server_close()


if __name__ == '__main__':
    # Reusar exactamente el arranque, políticas, conexión y teardown de #15.
    with patch.object(postgres_lab, 'verify', browser_test):
        postgres_lab.run()
