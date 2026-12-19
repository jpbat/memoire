# serve.py - o dashboard "Memórias" como app instalável (PWA), servido a partir deste PC.
#   pythonw src/serve.py          (arrancado no logon pela tarefa agendada "Memoire web")
#   http://localhost:8780/ no PC;  https://whitetower.taila31d1c.ts.net:10000/ no tailnet
#   (tailscale serve --bg --https=10000 http://127.0.0.1:8780)
# Só escuta em 127.0.0.1: o tailscale serve é a única entrada a partir de outros aparelhos.
#
# Lê C:\src\memoire\dashboard.html do disco em cada pedido, por isso mostra sempre o que o pipeline
# horário/rápido gerou por último, sem mudar nada no pipeline. O manifest e o service worker são
# acrescentados aqui (o ficheiro do Drive e o artefacto do claude.ai ficam como estão).
# Só serve uma lista fixa de caminhos: a pasta de dados tem inbox/ com segredos em bruto.
import json
import os
import re
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
WEB = os.path.join(ROOT, 'web')
PORT = int(os.environ.get('MEMOIRE_PORT', '8780'))
LOG = os.path.join(ROOT, 'logs', 'serve.log')
TAILNET_HOST = 'whitetower.taila31d1c.ts.net'


def data_dir():
    try:
        with open(os.path.join(ROOT, 'config.json'), encoding='utf-8') as f:
            return json.load(f).get('dataDir') or 'C:/src/memoire'
    except Exception:
        return 'C:/src/memoire'


DASHBOARD = os.path.join(data_dir(), 'dashboard.html')
# Cartões arquivados: {id: data ISO}. Fica em state/ (fora do que o build gera), por isso sobrevive
# aos builds e vale para todos os aparelhos. O build também o lê, para as cópias estáticas.
# As estrelas (cartões destacados) seguem o mesmo padrão em state/starred.json.
# caminho da API -> (ficheiro, campo do pedido POST, palavras para o log)
MARKS = {
    '/api/archive': (os.path.join(data_dir(), 'state', 'archived.json'), 'archived', ('arquivado', 'desarquivado')),
    '/api/star': (os.path.join(data_dir(), 'state', 'starred.json'), 'starred', ('com estrela', 'sem estrela')),
}
marks_lock = threading.Lock()
ALLOWED_HOSTS = {'localhost:%d' % PORT, '127.0.0.1:%d' % PORT, TAILNET_HOST, TAILNET_HOST + ':10000',
                 'whitetower', 'whitetower:10000'}

THEME_LIGHT, THEME_DARK = '#f6f6f4', '#111111'  # --surface-0 do dashboard
MANIFEST = json.dumps({
    'name': 'Memórias',
    'short_name': 'Memórias',
    'description': 'Tudo o que guardei no WhatsApp: temas, guias e pesquisa.',
    'lang': 'pt-PT',
    'id': '/',
    'start_url': '/',
    'scope': '/',
    'display': 'standalone',
    'background_color': THEME_LIGHT,
    'theme_color': THEME_LIGHT,
    'icons': [
        {'src': '/icon-192.png', 'sizes': '192x192', 'type': 'image/png', 'purpose': 'any'},
        {'src': '/icon-512.png', 'sizes': '512x512', 'type': 'image/png', 'purpose': 'any'},
        {'src': '/icon-maskable.png', 'sizes': '512x512', 'type': 'image/png', 'purpose': 'maskable'},
    ],
}, ensure_ascii=False, indent=1).encode('utf-8')

# Vai sempre à rede (dados sempre atuais) e guarda a última página vista, que só aparece se o PC
# ou o Tailscale não responderem.
SERVICE_WORKER = b"""const CACHE = "memorias-v1";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || req.mode !== "navigate") return;
  e.respondWith(fetch(req).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put("/", copy)); }
    return res;
  }).catch(() => caches.match("/").then((r) => r || Response.error())));
});
"""

PWA_HEAD = (
    '<link rel="manifest" href="/manifest.webmanifest">'
    '<link rel="icon" href="/favicon.ico"><link rel="apple-touch-icon" href="/apple-touch-icon.png">'
    f'<meta name="theme-color" content="{THEME_LIGHT}" media="(prefers-color-scheme: light)">'
    f'<meta name="theme-color" content="{THEME_DARK}" media="(prefers-color-scheme: dark)">'
    '<meta name="mobile-web-app-capable" content="yes">'
    '<meta name="apple-mobile-web-app-capable" content="yes">'
    '<meta name="apple-mobile-web-app-title" content="Memórias">'
    '<meta name="apple-mobile-web-app-status-bar-style" content="default">'
    '<script>if ("serviceWorker" in navigator && window.isSecureContext) '
    'navigator.serviceWorker.register("/sw.js").catch(() => {});</script>'
)

FILES = {  # caminho servido -> (ficheiro em web/, tipo)
    '/icon-192.png': ('icon-192.png', 'image/png'),
    '/icon-512.png': ('icon-512.png', 'image/png'),
    '/icon-maskable.png': ('icon-maskable.png', 'image/png'),
    '/apple-touch-icon.png': ('apple-touch-icon.png', 'image/png'),
    '/favicon.ico': ('favicon.ico', 'image/x-icon'),
}

last_good = {'mtime': None, 'page': None}


def log(*a):
    print(time.strftime('[%Y-%m-%d %H:%M:%S]'), *a, flush=True)


def page():
    """dashboard.html com o cabeçalho PWA. O build escreve o ficheiro no sítio: se o apanhar a meio
    (sem </html>), tenta outra vez e, em último caso, serve a última versão completa."""
    for _ in range(10):
        try:
            mtime = os.path.getmtime(DASHBOARD)
            if mtime == last_good['mtime']:
                return last_good['page']
            with open(DASHBOARD, encoding='utf-8') as f:
                html = f.read()
        except OSError:
            html = ''
        if html.rstrip().endswith('</html>'):
            html = html.replace('</head>', PWA_HEAD + '</head>', 1)
            last_good.update(mtime=mtime, page=html.encode('utf-8'))
            return last_good['page']
        time.sleep(0.3)
    return last_good['page']


def read_marks(file):
    try:
        with open(file, encoding='utf-8') as f:
            data = json.load(f)
        return data if isinstance(data, dict) else {}
    except (OSError, ValueError):
        return {}


def write_marks(file, data):
    tmp = file + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=1, sort_keys=True)
    os.replace(tmp, file)


ID_RE = re.compile(r'^[A-Za-z0-9_-]{1,80}$')


class H(BaseHTTPRequestHandler):
    server_version = 'Memoire'

    def send(self, code, body, ctype, cache=False):
        self.send_response(code)
        self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'public, max-age=604800' if cache else 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('X-Frame-Options', 'DENY')
        self.send_header('Referrer-Policy', 'no-referrer')
        self.end_headers()
        if self.command != 'HEAD':
            self.wfile.write(body)

    def do_GET(self):
        if self.headers.get('Host', '').lower() not in ALLOWED_HOSTS:
            return self.send(403, b'Host nao permitido', 'text/plain; charset=utf-8')
        path = urlsplit(self.path).path
        if path in ('/', '/index.html'):
            body = page()
            if body is None:
                return self.send(503, 'O dashboard ainda não foi gerado.'.encode('utf-8'), 'text/plain; charset=utf-8')
            return self.send(200, body, 'text/html; charset=utf-8')
        if path in MARKS:
            with marks_lock:
                body = json.dumps(read_marks(MARKS[path][0])).encode('utf-8')
            return self.send(200, body, 'application/json')
        if path == '/manifest.webmanifest':
            return self.send(200, MANIFEST, 'application/manifest+json')
        if path == '/sw.js':
            return self.send(200, SERVICE_WORKER, 'text/javascript; charset=utf-8')
        if path in FILES:
            name, ctype = FILES[path]
            try:
                with open(os.path.join(WEB, name), 'rb') as f:
                    return self.send(200, f.read(), ctype, cache=True)
            except OSError:
                pass
        return self.send(404, b'Nao encontrado', 'text/plain; charset=utf-8')

    do_HEAD = do_GET

    def do_POST(self):
        """POST /api/archive {"id": "...", "archived": bool} ou /api/star {"id": "...", "starred": bool}
        -> mapa atualizado {id: data}."""
        if self.headers.get('Host', '').lower() not in ALLOWED_HOSTS:
            return self.send(403, b'Host nao permitido', 'text/plain; charset=utf-8')
        origin = self.headers.get('Origin')
        if origin and urlsplit(origin).netloc.lower() not in ALLOWED_HOSTS:
            return self.send(403, b'Origem nao permitida', 'text/plain; charset=utf-8')
        path = urlsplit(self.path).path
        if path not in MARKS:
            return self.send(404, b'Nao encontrado', 'text/plain; charset=utf-8')
        if not self.headers.get('Content-Type', '').startswith('application/json'):
            return self.send(415, b'Esperava JSON', 'text/plain; charset=utf-8')
        try:
            n = int(self.headers.get('Content-Length') or 0)
            req = json.loads(self.rfile.read(min(n, 4096)) or b'{}')
            file, field, words = MARKS[path]
            item_id, on = req['id'], bool(req[field])
            if not isinstance(item_id, str) or not ID_RE.match(item_id):
                raise ValueError(item_id)
        except Exception:
            return self.send(400, b'Pedido invalido', 'text/plain; charset=utf-8')
        with marks_lock:
            data = read_marks(file)
            if on:
                data.setdefault(item_id, time.strftime('%Y-%m-%dT%H:%M:%S'))
            else:
                data.pop(item_id, None)
            write_marks(file, data)
            body = json.dumps(data).encode('utf-8')
        log((words[0] if on else words[1]) + ':', item_id)
        return self.send(200, body, 'application/json')

    def log_message(self, fmt, *a):
        pass


if __name__ == '__main__':
    if sys.stdout is None:  # pythonw
        os.makedirs(os.path.dirname(LOG), exist_ok=True)
        sys.stdout = sys.stderr = open(LOG, 'a', encoding='utf-8')
    ThreadingHTTPServer.request_queue_size = 256
    ThreadingHTTPServer.daemon_threads = True
    srv = ThreadingHTTPServer(('127.0.0.1', PORT), H)
    log('Memórias em http://localhost:%d/ (dashboard: %s)' % (PORT, DASHBOARD))
    srv.serve_forever()
