"""Index published CoupleToon pages and refresh the offline 3D shelf."""
import argparse
import base64
import json
from mimetypes import guess_type
from pathlib import Path
import re
from tempfile import NamedTemporaryFile
from urllib.parse import quote

HERE = Path(__file__).resolve().parent
PROJECT = HERE.parents[1]

INDEX = HERE / 'library-index.json'
PREVIEW = HERE.parent / 'bookshelf.html'
PAYLOAD = re.compile(r'(<script id="shelf-library" type="application/json">).*?(</script>)', re.S)
IMAGE_TYPES = {'.png', '.jpg', '.jpeg', '.webp'}


def load(path):
    return json.loads(path.read_text(encoding='utf-8'))


def write_changed(path, content):
    if path.exists() and path.read_text(encoding='utf-8') == content:
        return
    with NamedTemporaryFile(dir=path.parent, mode='w', encoding='utf-8', delete=False) as stream:
        temp = Path(stream.name)
        stream.write(content)
    try:
        temp.chmod(path.stat().st_mode & 0o777 if path.exists() else 0o644)
        temp.replace(path)
    finally:
        temp.unlink(missing_ok=True)


def image_path(path, directory):
    if not path.resolve().is_relative_to(directory.resolve()):
        raise ValueError(f'图片路径超出允许的目录 · {path}')
    if path.suffix.lower() not in IMAGE_TYPES or not path.is_file():
        raise ValueError(f'图片不存在或格式不支持 · {path}')
    return path


def published(base):
    edition = base / 'v3'
    release = edition / 'release.json'
    if release.is_file():
        for row in load(release)['episodes']:
            code = row['code']
            if not re.fullmatch(r'[0-9]{3,}', code):
                raise ValueError(f'无效集号 · {base.name}/{code}')
            paths = [f'light/{i:02}.png' for i in range(1, len(row['mapping']) + 1)]
            if not all(name in row['files'] for name in paths):
                raise ValueError(f'发布记录缺少阅读页 · {base.name}/{code}')
            yield code, row['title'], row.get('summary', ''), edition / code, paths
    else:
        issues = [issue for folder in ('issues', 'mcp-published')
                  for issue in (base / folder).glob('[0-9][0-9][0-9]*')]
        for issue in sorted(issues):
            archive = issue / 'archive.json'
            if not archive.is_file() or not re.fullmatch(r'[0-9]{3,}', issue.name):
                continue
            plan = load(issue / 'plan.json')
            yield issue.name, plan['title'], plan.get('summary', ''), issue, [
                page['file'] for page in load(archive)['pages']
            ]


def cover_path(project, base, key, fallback, configured=None, volume=None):
    if configured:
        return image_path(base / configured, base)
    stem = 'cover' if volume is None else f'cover-{volume}'
    for suffix in ('.webp', '.png', '.jpg', '.jpeg'):
        override = base / (stem + suffix)
        if override.is_file():
            return image_path(override, base)
    return fallback


def build_index(project):
    works = []
    work_ids = set()
    for base in sorted((project / 'library').iterdir()):
        if not base.is_dir() or base.is_symlink() or base.name.startswith('.'):
            continue
        metadata = base / 'shelf.json'
        meta = load(metadata) if metadata.is_file() else {}
        if meta.get('onShelf', True) is False:
            continue
        key = meta.get('id', base.name)
        if not re.fullmatch(r'[\w-]+', key) or key in work_ids:
            raise ValueError(f'书库 ID 无效或重复 · {base.name}/{key}')
        work_ids.add(key)
        if meta.get('novel'):
            novel = meta['novel']
            def reading_file(name, suffix):
                path = base / novel[name]
                if not path.resolve().is_relative_to(base.resolve()) or path.suffix != suffix or not path.is_file():
                    raise ValueError(f'小说文件无效 · {path}')
                return path.relative_to(project).as_posix()
            text_path = reading_file('text', '.json')
            content = load(project / text_path)
            if len(content['chapters']) != novel['chapterCount']:
                raise ValueError(f'小说章节数量与索引不符 · {base.name}')
            cover = image_path(base / meta['cover'], base).relative_to(project).as_posix()
            volumes = []
            for i, volume in enumerate(content.get('volumes', [])):
                volumes.append(dict(volume, number=i+1, cover=cover))
            works.append(dict(
                id=key, title=meta['title'], author=meta.get('author', ''), kind='小说',
                description=meta.get('description', ''), order=meta.get('order', 100),
                cover=cover, finishedCover=True, chapters=[], volumes=volumes, showVolumes=False, chapterCount=novel['chapterCount'],
                novel={'text': text_path, **({'epub': reading_file('epub', '.epub')} if novel.get('epub') else {})},
            ))
            continue
        releases = sorted(published(base), key=lambda row: int(row[0]))
        if not releases:
            continue
        title_source = meta.get('episodeTitleSource')
        title_directory = base / title_source if title_source else None
        if title_directory is not None and (
            not title_directory.resolve().is_relative_to(base.resolve()) or not title_directory.is_dir()
        ):
            raise ValueError(f'分集标题目录无效 · {base.name}/{title_source}')
        release_titles = {code: title for code, title, *_ in releases}
        chapters = []
        seen = set()
        for code, title, _, episode, paths in releases:
            if not paths or len(paths) != len(set(paths)) or code == '000' or code in seen:
                raise ValueError(f'集号重复或页序不完整 · {base.name}/{code}')
            seen.add(code)
            if title_directory is not None:
                caption = title_directory / f'{code}.txt'
                if not caption.resolve().is_relative_to(title_directory.resolve()):
                    raise ValueError(f'分集标题文件超出允许的目录 · {base.name}/{code}')
                if caption.is_file():
                    with caption.open(encoding='utf-8-sig') as stream:
                        title = stream.readline().strip() or title
            chapters.append(dict(code=code, title=title, pages=[
                image_path(episode / path, episode).relative_to(project).as_posix() for path in paths
            ]))
        cast = sorted((base / 'cast').glob('*.json'))
        name = meta.get('title') or (load(cast[-1]).get('series') if cast else None) or base.name
        cover = cover_path(project, base, key, project / chapters[0]['pages'][0], meta.get('cover'))
        volumes = []
        size = meta.get('volumeSize', 0)
        if type(size) is not int or size < 0:
            raise ValueError(f'分季集数必须是非负整数 · {base.name}')
        if size:
            groups = {}
            for chapter in chapters:
                number = (int(chapter['code']) - 1) // size + 1
                groups.setdefault(number, []).append(chapter)
            for number, group in groups.items():
                artwork = cover_path(project, base, f'{key}-{number}', project / group[0]['pages'][0],
                                     configured=meta.get('volumeCovers', {}).get(str(number)), volume=number)
                volumes.append(dict(number=number, title=release_titles[group[-1]['code']], start=group[0]['code'],
                                    end=group[-1]['code'], count=len(group), cover=artwork.relative_to(project).as_posix()))
        works.append(dict(id=key, title=name, author=meta.get('author', ''), kind=meta.get('kind', '漫画'),
                          description=meta.get('description', releases[0][2]), finishedCover=meta.get('finishedCover',False),
                          cover=cover.relative_to(project).as_posix(), chapters=chapters,
                          volumes=volumes, showVolumes=meta.get('showVolumes', True), order=meta.get('order', 100)))
    return dict(works=sorted(works, key=lambda work: (work['order'], work['id'])))


def embed_index(html, index, project=PROJECT):
    encoded_covers = {}

    def artwork(path):
        if path not in encoded_covers:
            source = image_path(project / path, project)
            data = base64.b64encode(source.read_bytes()).decode('ascii')
            encoded_covers[path] = f'data:{guess_type(source.name)[0]};base64,{data}'
        return encoded_covers[path]

    works = []
    for work in index['works']:
        chapters = [dict(chapter, pages=['../' + quote(path) for path in chapter['pages']])
                    for chapter in work['chapters']]
        volumes = [dict(volume, cover=artwork(volume['cover'])) for volume in work['volumes']]
        entry = dict(work, cover=artwork(work['cover']), chapters=chapters, volumes=volumes)
        if work.get('novel'):
            entry['novel'] = {key: '../' + quote(path) for key, path in work['novel'].items()}
            entry['novelChapters'] = load(project / work['novel']['text'])['chapters']
        works.append(entry)
    payload = json.dumps(dict(works=works), ensure_ascii=False, separators=(',', ':')).replace('<', r'\u003c')
    result, count = PAYLOAD.subn(lambda match: match[1] + payload + match[2], html, count=1)
    if not count:
        raise ValueError('书柜缺少索引入口，请在 design/shelf-3d 运行 npm run build')
    return result


def refresh(project=PROJECT, index_only=False):
    shelf_home = project / 'design/shelf-3d'
    index = build_index(project)
    preview = shelf_home.parent / 'bookshelf.html'
    rendered = None
    if not index_only and preview.is_file():
        rendered = embed_index(preview.read_text(encoding='utf-8'), index, project)
    write_changed(shelf_home / 'library-index.json', json.dumps(index, ensure_ascii=False, indent=2) + '\n')
    if rendered is not None:
        write_changed(preview, rendered)
    return index


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--index-only', action='store_true')
    args = parser.parse_args()
    try:
        index = refresh(index_only=args.index_only)
    except (OSError, ValueError, KeyError, TypeError) as exc:
        parser.exit(1, f'书库索引刷新失败 · {exc}\n')
    print(f"3D 书柜 · {len(index['works'])} 部作品 · {sum(len(w['chapters']) for w in index['works'])} 集")


if __name__ == '__main__':
    main()
