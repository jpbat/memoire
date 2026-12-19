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
import secrets
import subprocess
import sys
import threading
import time
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
WEB = os.path.join(ROOT, 'web')
PORT = int(os.environ.get('MEMOIRE_PORT', '8780'))
TAILNET_HOST = 'whitetower.taila31d1c.ts.net'


def config():
    try:
        with open(os.path.join(ROOT, 'config.json'), encoding='utf-8') as f:
            return json.load(f)
    except Exception:
        return {}


def data_dir():
    return os.environ.get('KB_DATA_DIR') or config().get('dataDir') or 'C:/src/memoire'


# Código no repositório; logs (e segredos, node_modules...) na pasta de runtime, fora do Drive.
RUNTIME = os.environ.get('KB_RUNTIME_DIR') or config().get('runtimeDir') or ROOT
LOG = os.path.join(RUNTIME, 'logs', 'serve.log')
DASHBOARD = os.path.join(data_dir(), 'dashboard.html')
INDEX = os.path.join(data_dir(), 'index.json')
MESSAGES = os.path.join(data_dir(), 'inbox', 'messages.jsonl')
EDITS = os.path.join(data_dir(), 'state', 'edits.json')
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
    # Aparece no menu "Partilhar" do Android: o link vai direto para a fila de análise (/share).
    'share_target': {'action': '/share', 'method': 'GET', 'params': {'title': 'title', 'text': 'text', 'url': 'url'}},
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

# ---- Miniaturas: só as imagens que o index.json referencia (inbox/ tem outras coisas) ----
thumbs_cache = {'mtime': None, 'set': frozenset()}
THUMB_RE = re.compile(r'^inbox/media/[A-Za-z0-9_-]+(/[A-Za-z0-9_-]+)?\.(jpe?g|png|webp)$', re.I)
IMG_TYPES = {'jpg': 'image/jpeg', 'jpeg': 'image/jpeg', 'png': 'image/png', 'webp': 'image/webp'}


def allowed_thumbs():
    try:
        mtime = os.path.getmtime(INDEX)
        if mtime != thumbs_cache['mtime']:
            with open(INDEX, encoding='utf-8') as f:
                items = json.load(f)
            thumbs_cache.update(mtime=mtime, set=frozenset(i['thumb'] for i in items if isinstance(i.get('thumb'), str) and THUMB_RE.match(i['thumb'])))
    except (OSError, ValueError):
        pass
    return thumbs_cache['set']


# ---- Guardar a partir da app (menu Partilhar ou botão +) ----
# Escreve no inbox/messages.jsonl como o listener do WhatsApp e corre a análise rápida (run-hourly.ps1 -Quick)
# pouco depois. Se outra execução estiver a correr (exit 5), tenta outra vez daqui a 2 minutos.
save_lock = threading.Lock()
quick = {'timer': None, 'running': False, 'again': False}
URL_RE = re.compile(r'https?://[^\s<>"\']+')


def save_text(text):
    text = (text or '').strip()[:4000]
    if not text:
        return None
    urls = list(dict.fromkeys(u.rstrip('),.;!?') for u in URL_RE.findall(text)))
    rec = {
        'id': 'APP' + secrets.token_hex(8).upper(),
        'ts': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.000Z'),
        'source': 'app', 'type': 'text', 'text': text, 'urls': urls,
    }
    with save_lock:
        with open(MESSAGES, 'a', encoding='utf-8') as f:
            f.write(json.dumps(rec, ensure_ascii=False) + '\n')
    log('guardado pela app:', rec['id'], text[:100])
    schedule_quick(30)
    return rec


def schedule_quick(delay):
    if config().get('quickRun') is False:
        return
    with save_lock:
        if quick['running']:
            quick['again'] = True
            return
        if quick['timer']:
            quick['timer'].cancel()
        quick['timer'] = threading.Timer(delay, run_quick)
        quick['timer'].daemon = True
        quick['timer'].start()


def run_quick():
    with save_lock:
        quick.update(running=True, again=False, timer=None)
    code = None
    try:
        code = subprocess.run(['powershell.exe', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File',
                               os.path.join(ROOT, 'run-hourly.ps1'), '-Quick'], cwd=ROOT,
                              creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0), timeout=3600).returncode
    except Exception as e:  # noqa: BLE001
        log('análise rápida falhou:', e)
    log('análise rápida terminou (exit %s)' % code)
    with save_lock:
        quick['running'] = False
        again = quick['again']
    if code == 5:
        schedule_quick(120)
    elif again:
        schedule_quick(30)


SAVED_PAGE = '''<!DOCTYPE html><html lang="pt-PT"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Memórias</title>
<meta http-equiv="refresh" content="1;url=/#guardado">
<style>body{font:16px system-ui,sans-serif;display:grid;place-items:center;height:100vh;margin:0;background:#f4f2ee;color:#1c1b19}
@media (prefers-color-scheme:dark){body{background:#121212;color:#eeece8}}</style></head>
<body><p>%s</p></body></html>'''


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
            version = '<script>window.MEMORIAS_VERSION=%d;</script>' % int(mtime)
            html = html.replace('</head>', PWA_HEAD + version + '</head>', 1)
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
        if path == '/api/version':
            try:
                v = int(os.path.getmtime(DASHBOARD))
            except OSError:
                v = 0
            return self.send(200, json.dumps({'v': v}).encode('utf-8'), 'application/json')
        if path == '/api/edit':
            with marks_lock:
                body = json.dumps(read_marks(EDITS)).encode('utf-8')
            return self.send(200, body, 'application/json')
        if path == '/share':
            q = parse_qs(urlsplit(self.path).query)
            parts = [q.get(k, [''])[0].strip() for k in ('title', 'text', 'url')]
            # o Android costuma pôr o link em "text"; evita repetir o mesmo link
            text = '\n'.join(p for i, p in enumerate(parts) if p and p not in parts[:i] and not (i == 2 and p in parts[1]))
            rec = save_text(text)
            msg = 'Guardado ✓ A análise começa dentro de instantes.' if rec else 'Nada para guardar.'
            return self.send(200, (SAVED_PAGE % msg).encode('utf-8'), 'text/html; charset=utf-8')
        if THUMB_RE.match(path.lstrip('/')):
            rel = path.lstrip('/')
            if rel in allowed_thumbs():
                try:
                    with open(os.path.join(data_dir(), *rel.split('/')), 'rb') as f:
                        return self.send(200, f.read(), IMG_TYPES[rel.rsplit('.', 1)[1].lower()], cache=True)
                except OSError:
                    pass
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
        if path not in MARKS and path not in ('/api/edit', '/api/add'):
            return self.send(404, b'Nao encontrado', 'text/plain; charset=utf-8')
        if not self.headers.get('Content-Type', '').startswith('application/json'):
            return self.send(415, b'Esperava JSON', 'text/plain; charset=utf-8')
        if path == '/api/add':
            return self.add()
        if path == '/api/edit':
            return self.edit()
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

    def body_json(self, limit=16384):
        n = int(self.headers.get('Content-Length') or 0)
        if n > limit:
            raise ValueError('too big')
        req = json.loads(self.rfile.read(n) or b'{}')
        if not isinstance(req, dict):
            raise ValueError('not an object')
        return req

    def add(self):
        """POST /api/add {"text": "..."} -> guarda como se viesse do WhatsApp."""
        try:
            text = self.body_json().get('text')
            if not isinstance(text, str):
                raise ValueError(text)
        except Exception:
            return self.send(400, b'Pedido invalido', 'text/plain; charset=utf-8')
        rec = save_text(text)
        if not rec:
            return self.send(400, b'Texto vazio', 'text/plain; charset=utf-8')
        return self.send(200, json.dumps({'id': rec['id']}).encode('utf-8'), 'application/json')

    def edit(self):
        """POST /api/edit {"id", "category"?, "topic"?, "note"?}: valores vazios apagam a alteração.
        -> mapa atualizado {id: {category, topic, note, at}}."""
        try:
            req = self.body_json()
            item_id = req['id']
            if not isinstance(item_id, str) or not ID_RE.match(item_id):
                raise ValueError(item_id)
            limits = {'category': 60, 'topic': 80, 'note': 3000}
            fields = {}
            for k, lim in limits.items():
                if k in req:
                    v = req[k]
                    if v is not None and not isinstance(v, str):
                        raise ValueError(k)
                    fields[k] = (v or '').strip()[:lim]
        except Exception:
            return self.send(400, b'Pedido invalido', 'text/plain; charset=utf-8')
        with marks_lock:
            data = read_marks(EDITS)
            cur = {k: v for k, v in (data.get(item_id) or {}).items() if k in ('category', 'topic', 'note')}
            for k, v in fields.items():
                if v:
                    cur[k] = v
                else:
                    cur.pop(k, None)
            if cur:
                cur['at'] = time.strftime('%Y-%m-%dT%H:%M:%S')
                data[item_id] = cur
            else:
                data.pop(item_id, None)
            write_marks(EDITS, data)
            body = json.dumps(data, ensure_ascii=False).encode('utf-8')
        log('editado:', item_id, ', '.join(fields))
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
