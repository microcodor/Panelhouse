"""Serve the compiled shelf and published reading assets on this Mac."""
import argparse
from functools import lru_cache
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from mimetypes import guess_type
from pathlib import Path
import shutil
import webbrowser
from urllib.parse import quote, unquote, urlsplit

from prepare_library import HERE, INDEX, PROJECT, load

DIST = HERE / 'dist'


def media(path):
    return '/media/' + quote(path)


@lru_cache(maxsize=1)
def publication(_version):
    manifest = load(INDEX)
    assets = set()
    catalog, works = [], {}
    for work in manifest['works']:
        assets.add(work['cover'])
        for volume in work['volumes']:
            assets.add(volume['cover'])
        chapters = []
        for chapter in work['chapters']:
            assets.update(chapter['pages'])
            chapters.append(dict(chapter, pages=[media(path) for path in chapter['pages']]))
        works[work['id']] = {'chapters': chapters}
        novel = {}
        if work.get('novel'):
            assets.update(work['novel'].values())
            novel['novel'] = {key: media(path) for key, path in work['novel'].items()}
        catalog.append(dict(
            {key: value for key, value in work.items() if key != 'chapters'},
            chapterCount=work.get('chapterCount', len(chapters)), cover=media(work['cover']), **novel,
            volumes=[dict(volume, cover=media(volume['cover'])) for volume in work['volumes']],
        ))
    return {'works': catalog}, works, assets


class ShelfRequest(BaseHTTPRequestHandler):
    def do_GET(self):
        self.serve()

    def do_HEAD(self):
        self.serve(body=False)

    def serve(self, body=True):
        path = unquote(urlsplit(self.path).path)
        if path == '/' or path == '/index.html':
            return self.send_file(DIST / 'index.html', DIST, body)
        if path.startswith('/assets/'):
            return self.send_file(DIST / path.lstrip('/'), DIST / 'assets', body)
        if not (path == '/catalog.json' or path.startswith(('/works/', '/media/'))):
            return self.send_error(404)
        try:
            catalog, works, assets = publication(INDEX.stat().st_mtime_ns)
        except (OSError, ValueError, KeyError):
            self.log_error('Could not load the published index')
            return self.send_error(503, 'Published index unavailable')
        if path == '/catalog.json':
            return self.send_json(catalog, body)
        if path.startswith('/works/') and path.endswith('.json'):
            work = works.get(path[len('/works/'):-len('.json')])
            if work is not None:
                return self.send_json(work, body)
        if path.startswith('/media/'):
            name = path[len('/media/'):]
            if name in assets:
                return self.send_file(PROJECT / name, PROJECT, body)
        self.send_error(404)

    def send_json(self, value, body):
        content = json.dumps(value, ensure_ascii=False, separators=(',', ':')).encode()
        self.send_headers('application/json; charset=utf-8', len(content))
        if body:
            self.wfile.write(content)

    def send_file(self, path, root, body):
        if not path.resolve().is_relative_to(root.resolve()):
            return self.send_error(404)
        try:
            stream = path.open('rb')
        except OSError:
            return self.send_error(404)
        with stream:
            self.send_headers(guess_type(path.name)[0] or 'application/octet-stream', path.stat().st_size)
            if body:
                try:
                    shutil.copyfileobj(stream, self.wfile)
                except (BrokenPipeError, ConnectionResetError):
                    pass

    def send_headers(self, content_type, length):
        self.send_response(200)
        self.send_header('Content-Type', content_type)
        self.send_header('Content-Length', str(length))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.end_headers()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, default=4173)
    parser.add_argument('--open', action='store_true')
    args = parser.parse_args()
    if not (DIST / 'index.html').is_file() or not INDEX.is_file():
        parser.error('请先运行 npm run build')
    try:
        with ThreadingHTTPServer(('127.0.0.1', args.port), ShelfRequest) as server:
            url = f'http://127.0.0.1:{server.server_port}'
            print(f'Panelhouse 书柜 · {url}', flush=True)
            if args.open:
                webbrowser.open(url)
            server.serve_forever()
    except KeyboardInterrupt:
        pass
    except OSError as exc:
        parser.exit(1, f'书柜启动失败 · {exc}\n')


if __name__ == '__main__':
    main()
