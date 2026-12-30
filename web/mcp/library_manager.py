"""Local write operations for the Panelhouse book catalog."""
from contextlib import contextmanager, suppress
import fcntl
from hashlib import sha256
import json
from pathlib import Path
import re
import shutil
from PIL import Image
import sys
from tempfile import TemporaryDirectory
from uuid import uuid4

PROJECT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PROJECT / 'design/shelf-3d'))
from prepare_library import load, published, refresh, write_changed


def save(path, data):
    write_changed(path, json.dumps(data, ensure_ascii=False, indent=2) + '\n')


def nonempty(value, label, limit):
    value = value.strip()
    if not value or len(value) > limit:
        raise ValueError(f'{label}须为 1–{limit} 个字符')
    return value


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


def snapshot(draft):
    fields = {key: draft[key] for key in ('revision', 'title', 'summary', 'pages')}
    return sha256(json.dumps(fields, ensure_ascii=False, sort_keys=True).encode()).hexdigest()


def is_reviewed(draft):
    return (draft.get('review') or {}).get('snapshot') == snapshot(draft)


def image(input_path, target, stem):
    source = Path(input_path).expanduser()
    if not source.is_absolute() or not source.is_file() or source.stat().st_size > 40 * 1024 * 1024:
        raise ValueError(f'请提供 40 MB 以内的本机图片绝对路径 · {input_path}')
    suffix = source.suffix.lower()
    formats = {'.png': 'png', '.jpg': 'jpeg', '.jpeg': 'jpeg', '.webp': 'webp'}
    if suffix not in formats:
        raise ValueError('支持 PNG、JPEG 和 WebP')
    destination = target / (stem + suffix)
    shutil.copyfile(source, destination)
    with destination.open('rb') as stream:
        header = stream.read(16)
    signatures = {
        'png': header.startswith(b'\x89PNG\r\n\x1a\n'),
        'jpeg': header.startswith(b'\xff\xd8\xff'),
        'webp': header.startswith(b'RIFF') and header[8:12] == b'WEBP',
    }
    if not signatures[formats[suffix]]:
        raise ValueError(f'图片内容与扩展名不一致 · {source.name}')
    try:
        with Image.open(destination) as decoded:
            size = list(decoded.size)
            decoded.verify()
    except (OSError, SyntaxError) as exc:
        raise ValueError(f'无法读取图片 · {source.name}') from exc
    if min(size) < 1 or max(size) > 8192:
        raise ValueError(f'无法读取图片或尺寸超过 8192 像素 · {source.name}')
    return dict(file=destination.name, size=size, hash=digest(destination))


class Library:
    def __init__(self, project=PROJECT):
        self.project = project.resolve()
        self.root = self.project / 'library'

    @contextmanager
    def locked(self):
        with (self.root / '.mcp.lock').open('a') as lock:
            fcntl.flock(lock, fcntl.LOCK_EX)
            yield

    def works(self):
        for base in sorted(self.root.iterdir()):
            if base.is_dir() and not base.is_symlink() and not base.name.startswith('.'):
                config = base / 'shelf.json'
                metadata = load(config) if config.is_file() else {}
                yield metadata.get('id', base.name), base, metadata

    def work(self, work_id):
        for key, base, meta in self.works():
            if key == work_id:
                return base, meta
        raise ValueError(f'找不到作品 · {work_id}')

    def list(self, work_id=None):
        result = []
        with self.locked():
            for key, base, meta in self.works():
                if work_id is not None and key != work_id:
                    continue
                release = sorted(published(base), key=lambda row: int(row[0]))
                catalog = [{'code': code, 'title': title, 'status': 'published', 'pages': len(files)}
                           for code, title, _, _, files in release]
                codes = {row['code'] for row in catalog}
                for state in sorted(base.glob('.mcp-drafts/*/current.json')):
                    code = state.parent.name
                    if code not in codes:
                        draft = load(state)
                        catalog.append({'code': code, 'title': draft['title'], 'status': 'reviewed' if is_reviewed(draft) else 'draft',
                                        'pages': len(draft['pages'])})
                cast = sorted((base / 'cast').glob('*.json'))
                title = meta.get('title') or (load(cast[-1]).get('series') if cast else base.name)
                row = {'id': key, 'title': title, 'published': len(release), 'total': len(catalog),
                       'onShelf': meta.get('onShelf', True) and bool(release), 'showVolumes': meta.get('showVolumes', True),
                       'publication': 'serial' if (base / 'v3/release.json').is_file() else 'archive'}
                if meta.get('novel'):
                    row.update(publication='novel', chapterCount=meta['novel']['chapterCount'],
                               onShelf=meta.get('onShelf', True))
                if work_id is not None:
                    row['episodes'] = sorted(catalog, key=lambda episode: int(episode['code']))
                result.append(row)
            if work_id is not None and not result:
                raise ValueError(f'找不到作品 · {work_id}')
        return result

    def create(self, work_id, title, author, description, volume_size, order):
        if not re.fullmatch(r'[a-z0-9][a-z0-9_-]{0,62}', work_id):
            raise ValueError('作品 ID 使用小写拉丁字母、数字、短横线或下划线')
        title = nonempty(title, '书名', 80)
        if not 0 <= volume_size <= 1000:
            raise ValueError('每季集数须在 0–1000 范围内')
        with self.locked():
            base = self.root / work_id
            if base.exists() or any(key == work_id for key, _, _ in self.works()):
                raise ValueError(f'作品 ID 已存在 · {work_id}')
            with TemporaryDirectory(dir=self.root, prefix='.mcp-work-') as temp:
                candidate = Path(temp) / work_id
                candidate.mkdir()
                save(candidate / 'shelf.json', dict(id=work_id, title=title, author=author.strip(),
                     description=description.strip(), kind='漫画', volumeSize=volume_size, order=order))
                candidate.rename(base)
        return {'id': work_id, 'title': title, 'status': 'draft'}

    def change_metadata(self, base, old, updated):
        config = base / 'shelf.json'
        existed = config.is_file()
        save(config, updated)
        try:
            refresh(self.project)
        except Exception:
            if existed:
                save(config, old)
            else:
                config.unlink(missing_ok=True)
            with suppress(Exception):
                refresh(self.project)
            raise

    def update(self, work_id, title, author, description, order, on_shelf=None, show_volumes=None):
        with self.locked():
            base, previous = self.work(work_id)
            values = {'title': nonempty(title, '书名', 80) if title is not None else None,
                      'author': author.strip() if author is not None else None,
                      'description': description.strip() if description is not None else None,
                      'order': order, 'onShelf': on_shelf, 'showVolumes': show_volumes}
            updated = dict(previous, **{key: value for key, value in values.items() if value is not None})
            self.change_metadata(base, previous, updated)
        return {'id': work_id, **updated}

    def cover(self, work_id, source, volume):
        with self.locked():
            base, previous = self.work(work_id)
            if volume is not None:
                size = previous.get('volumeSize', 0)
                if not size or volume < 1:
                    raise ValueError('请为启用分季的作品指定正整数卷号')
            covers = base / 'covers'
            if not covers.resolve().is_relative_to(base.resolve()):
                raise ValueError('封面目录超出作品范围')
            covers.mkdir(exist_ok=True)
            with TemporaryDirectory(dir=covers, prefix='.mcp-cover-') as temp:
                source_file = image(source, Path(temp), 'cover')
                suffix = Path(source_file['file']).suffix
                path = covers / ('cover-' + source_file['hash'] + suffix)
                if not path.exists():
                    (Path(temp) / source_file['file']).replace(path)
            relative = path.relative_to(base).as_posix()
            updated = dict(previous)
            if volume is None:
                updated['cover'] = relative
            else:
                updated['volumeCovers'] = {**previous.get('volumeCovers', {}), str(volume): relative}
            self.change_metadata(base, previous, updated)
        return {'id': work_id, 'volume': volume, 'file': str(path)}

    def draft_dir(self, base, code):
        if not re.fullmatch(r'[0-9]{3,8}', code) or code != f'{int(code):03}' or int(code) == 0:
            raise ValueError('集号使用 001、002 等正数')
        directory = base / '.mcp-drafts' / code
        if not directory.resolve().is_relative_to(base.resolve()):
            raise ValueError('草稿目录超出作品范围')
        return directory

    def archive_enabled(self, base, code):
        if (base / 'v3/release.json').is_file():
            raise ValueError('此作品有独立发布清单，请使用原归档流程')
        if any((base / folder / code).exists() for folder in ('issues', 'mcp-published')):
            raise ValueError(f'已有正式稿或制作目录占用集号 · {code}')

    def stage(self, work_id, code, title, pages, summary):
        title = nonempty(title, '分集标题', 100)
        if not 1 <= len(pages) <= 60:
            raise ValueError('每集须提供 1–60 张按阅读顺序排列的独立图片')
        with self.locked():
            base, _ = self.work(work_id)
            directory = self.draft_dir(base, code)
            self.archive_enabled(base, code)
            directory.mkdir(parents=True, exist_ok=True)
            with TemporaryDirectory(dir=directory, prefix='.mcp-pages-') as temp:
                temporary = Path(temp) / 'version'
                temporary.mkdir()
                entries = [image(path, temporary, f'{i:02}') for i, path in enumerate(pages, 1)]
                if len({entry['hash'] for entry in entries}) != len(entries):
                    raise ValueError('同集出现重复图片，请检查页序')
                revision = uuid4().hex
                temporary.rename(directory / revision)
                save(directory / 'current.json', dict(revision=revision, title=title, summary=summary.strip(), pages=entries))
            return self.inspect_draft(directory)

    def inspect_draft(self, directory):
        current = directory / 'current.json'
        if not current.is_file():
            raise ValueError('该集没有 MCP 草稿')
        draft = load(current)
        if not re.fullmatch(r'[0-9a-f]{32}', draft['revision']):
            raise ValueError('草稿版本无效')
        version = directory / draft['revision']
        paths = [str(version / row['file']) for row in draft['pages']]
        for path, row in zip(paths, draft['pages']):
            file = Path(path)
            if not file.resolve().is_relative_to(version.resolve()) or not file.is_file() or digest(file) != row['hash']:
                raise ValueError(f'草稿图片发生变化，请重新导入 · {path}')
        return {'code': directory.name, 'revision': draft['revision'], 'title': draft['title'],
                'summary': draft['summary'], 'status': 'reviewed' if is_reviewed(draft) else 'draft',
                'pages': [dict(row, path=path) for row, path in zip(draft['pages'], paths)]}

    def inspect(self, work_id, code):
        with self.locked():
            base, _ = self.work(work_id)
            return self.inspect_draft(self.draft_dir(base, code))

    def review(self, work_id, code, revision, observation):
        observation = nonempty(observation, '逐页审核记录', 4000)
        with self.locked():
            base, _ = self.work(work_id)
            directory = self.draft_dir(base, code)
            self.archive_enabled(base, code)
            draft = self.inspect_draft(directory)
            if draft['revision'] != revision:
                raise ValueError('待审版本已更新，请重新检查')
            path = directory / 'current.json'
            current = load(path)
            save(path, dict(current, review={'observation': observation, 'snapshot': snapshot(current)}))
        return {'id': work_id, 'code': code, 'revision': revision, 'status': 'reviewed'}

    def publish(self, work_id, code, revision):
        with self.locked():
            base, _ = self.work(work_id)
            directory = self.draft_dir(base, code)
            parent = base / 'mcp-published'
            if not parent.resolve().is_relative_to(base.resolve()):
                raise ValueError('发布目录超出作品范围')
            target = parent / code
            if target.is_symlink():
                raise ValueError('发布目录必须是作品内的实际目录')
            if (target / 'archive.json').is_file() and load(target / 'archive.json').get('version') == revision:
                refresh(self.project)
                return {'id': work_id, 'code': code, 'status': 'published'}
            self.archive_enabled(base, code)
            draft = self.inspect_draft(directory)
            if draft['revision'] != revision or draft['status'] != 'reviewed':
                raise ValueError('请先审核要发布的这个版本')
            parent.mkdir(exist_ok=True)
            with TemporaryDirectory(dir=parent, prefix='.mcp-release-') as temp:
                candidate = Path(temp) / code
                candidate.mkdir()
                records = []
                for row in draft['pages']:
                    source = Path(row['path'])
                    destination = candidate / row['file']
                    shutil.copyfile(source, destination)
                    if digest(destination) != row['hash']:
                        raise ValueError('图片在发布过程中发生变化，请重新审核')
                    records.append({key: row[key] for key in ('file', 'size', 'hash')})
                save(candidate / 'plan.json', dict(title=draft['title'], summary=draft['summary']))
                save(candidate / 'archive.json', dict(version=revision, pages=records,
                     review=load(directory / 'current.json')['review']['observation']))
                candidate.rename(target)
                try:
                    refresh(self.project)
                except Exception:
                    target.rename(candidate)
                    with suppress(Exception):
                        refresh(self.project)
                    raise
        return {'id': work_id, 'code': code, 'status': 'published'}
