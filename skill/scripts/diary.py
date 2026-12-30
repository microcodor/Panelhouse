"""CoupleToon 3.1 • local series library. Python 3.9+, standard library."""
from pathlib import Path
import wardrobe, scenes, cinema
import html, argparse, json, hashlib, os, re, struct, sys, tempfile, zlib
from datetime import datetime, timezone

def require(ok,msg):
    if not ok: raise ValueError(msg)

def load(p):
    return json.loads(Path(p).read_text(encoding='utf8'))

def pretty(x):
    return json.dumps(x,ensure_ascii=False,indent=2)+'\n'

def save(p,data):
    if not isinstance(data,(str,bytes)):data=pretty(data)
    if isinstance(data,str):data=data.encode()
    p.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=p.parent,delete=False) as f:
        f.write(data)
    os.replace(f.name,p)

def digest(data):
    return hashlib.sha256(data).hexdigest()

def valid_id(s):
    require(isinstance(s,str) and re.fullmatch(r'[\w-]{1,80}',s),'ID 只能含文字、数字、下划线或短横线')
    return s

def string(s):return isinstance(s,str) and bool(s.strip())

def png(data):
    require(data.startswith(b'\x89PNG\r\n\x1a\n'),'请提供 PNG 原图')
    i=8; parts=[]; size=None
    while i+12<=len(data):
        n=int.from_bytes(data[i:i+4],'big'); tag=data[i+4:i+8];v=data[i+8:i+8+n];i+=12+n
        require(i<=len(data) and zlib.crc32(tag+v)==int.from_bytes(data[i-4:i],'big'),'PNG 损坏')
        if tag==b'IHDR':size=struct.unpack('>II',v[:8])
        if tag==b'IDAT':parts.append(v)
        if tag==b'IEND':
            require(size and min(size)>0 and parts and zlib.decompress(b''.join(parts)),'缺少像素')
            return list(size)
    raise ValueError('PNG 不完整')

def file_list(p):return sorted(p.glob('*.json'),key=lambda x:int(x.stem))
def latest(p):return load(file_list(p)[-1])
def append(p,x):
    p.mkdir(parents=True,exist_ok=True)
    path=p/('%04d.json'%(len(file_list(p))+1))
    with path.open('x',encoding='utf8') as f:f.write(pretty(x))
    return path.name

def put_cast(base,src):
    c=load(src); people=c['people']
    require(isinstance(people,dict) and people and string(c['series']) and string(c['style']),'缺少角色、系列名或风格')
    for key,person in people.items():
        valid_id(key)
        require(all(string(person.get(k)) for k in ['name','look']),key+' 缺少名称或外形')
    for a,rel,b in c.get('relations',[]):
        require(a in people and b in people and a!=b and string(rel),'关系须引用两个存在的角色')
    cinema.validate(c)
    for person in [c,*people.values(),*cinema.stages(c)]:
        if person.get('reference'):
            path=Path(src).resolve().parent/person['reference']
            data=path.read_bytes()
            require(data.startswith((b'\xff\xd8',b'\x89PNG')), '参考图需为 JPEG 或 PNG')
            dst=base/'refs'/(digest(data)+('.png' if data.startswith(b'\x89') else '.jpg'))
            if not dst.exists():save(dst,data)
            person['reference']=str(dst.relative_to(base))
    if file_list(base/'cast') and latest(base/'cast')==c:return '角色设定未改变'
    return append(base/'cast',c)

def issues(base):
    return sorted([d for d in (base/'issues').glob('*') if d.name.isdigit() and d.is_dir()],key=lambda d:int(d.name))

def history(base,query=''):
    out=[]
    for d in issues(base):
        if not (d/'archive.json').exists():continue
        a=load(d/'archive.json'); plan=load(d/'plan.json')
        if query.casefold() in (d.name+pretty(plan)+pretty(a)+(d/'cast.json').read_text(encoding='utf8')).casefold():
            out.append(dict(number=d.name,title=plan['title'],summary=plan['summary'],hook=plan.get('hook',''),characters=plan['cast_ids'],style=plan['style'],pages=a['pages']))
    return out

def prepare(base,src):
    p=load(src); c=latest(base/'cast')
    require(all(string(p.get(k)) for k in ['title','summary','style','series_code']),'缺少标题、摘要、风格或系列')
    ids=p['cast_ids']
    require(isinstance(ids,list) and ids and set(ids)<=c['people'].keys(),'角色 ID 无效')
    require(isinstance(p['pages'],list) and p['pages'],'缺少分镜')
    for page in p['pages']:
        require(isinstance(page,list) and page,'空白页')
        for panel in page:
            require(string(panel['shot']) and isinstance(panel['text'],list) and all(string(t) for t in panel['text']),'分镜须含 shot 和 text 数组')
    require(isinstance(p.get('lettering',[]),list) and all(string(t) for t in p.get('lettering',[])),'标题与页脚须为文字列表')
    mode=p.setdefault('layout','single')
    require(mode in ('single','page'),'layout 只能是 single 或 page')
    if mode=='single':
        p['pages']=[[panel] for page in p['pages'] for panel in page]
        p.setdefault('aspect','4:5')
        p.setdefault('caption',p['title'])
    p.setdefault('casting','亚洲人形象，保持定妆特征')
    cards=wardrobe.lock(base,p)
    locations=scenes.lock(base,p)
    if p.get('mode')=='cinema' or c.get('mode')=='cinema':
        p['mode']='cinema'
        cinema.compile_shots(base,c,p)
    return p,c,cards,locations

def start(base,src):
    p,c,cards,locations=prepare(base,src)
    previous=history(base)
    n=max([int(d.name) for d in issues(base)]+[0])+1
    d=base/'issues'/f'{n:03d}';d.mkdir(parents=True)
    for filename,blob in cards.items():save(d/'wardrobe'/filename,blob)
    for filename,blob in locations.items():save(d/'scenes'/filename,blob)
    save(d/'plan.json',p);save(d/'cast.json',c)
    save(d/'context.json',previous[-3:])
    return d.name

def review_template(plan):
    def fields(panel):
        obs=dict(text=None,identity=None,action=None,continuity=None,note='')
        if 'outfit' in panel:obs['outfit']=None
        if panel.get('scene_id') in plan.get('scene_refs',{}):obs['scene']=None
        if 'cinema' in panel:
            obs['cinema']=dict.fromkeys(cinema.CHECKS)
            obs['faces']=dict.fromkeys(panel['cinema']['visible'])
        return obs
    return {'lettering':None,'panels':[[fields(panel) for panel in page] for page in plan['pages']]}

def inspect(plan,review):
    errors=[]
    require(len(review['panels'])==len(plan['pages']),'审核页数不符')
    if review['lettering']!=plan.get('lettering',[]):errors.append('标题、页眉或页脚文字不符')
    for i,(page,checks) in enumerate(zip(plan['pages'],review['panels']),1):
        require(len(page)==len(checks),'审核格数不符')
        for j,(panel,obs) in enumerate(zip(page,checks),1):
            prefix=f'第{i}页第{j}格'
            if obs['text']!=panel['text']:errors.append(prefix+' 文字或说话人不符，应为 '+str(panel['text']))
            for k,n in [('identity','造型'),('action','动作与手部接触'),('continuity','道具、顺序与连续性')]:
                if obs.get(k) is not True:errors.append(prefix+' 请复核'+n)
            if 'outfit' in panel and obs.get('outfit') is not True:errors.append(prefix+' 请复核穿搭 '+panel['outfit'])
            if panel.get('scene_id') in plan.get('scene_refs',{}) and obs.get('scene') is not True:
                errors.append(prefix+' 请复核场景、道具和光线 '+panel['scene_id'])
            if plan.get('mode')=='cinema':
                errors.extend(prefix+' '+e for e in cinema.review(panel,obs))
            if not string(obs.get('note')):errors.append(prefix+' 缺少目视依据')
            elif any(x.startswith(prefix+' ') for x in errors): errors.append(prefix+' 观察记录 '+obs['note'])
    return errors

def integrity(d,r):
    m=load(r/'manifest.json')
    for k in ['plan.json','cast.json']:
        require(digest((d/k).read_bytes())==m[k],k+' 已变更，请重新送审')
    plan=load(d/'plan.json')
    if plan.get('mode')=='cinema':
        cinema.cards(d.parents[1],plan,d)
    for code,item in plan.get('scene_refs',{}).items():scenes.checked(d/'scenes',code,item)
    for item in plan.get('looks',{}).values():wardrobe.checked(d/'wardrobe',item)
    for page in m['pages']:
        data=(r/page['file']).read_bytes()
        require(digest(data)==page['hash'] and png(data)==page['size'],'送审图发生变更')
    return m

def submit(d,files):
    plan=load(d/'plan.json')
    if plan.get('mode')=='cinema':cinema.cards(d.parents[1],plan,d)
    require(len(files)==len(plan['pages']),'请按顺序提供每页 PNG')
    data=[Path(f).read_bytes() for f in files]
    meta=[dict(file=f'{i:02d}.png',size=png(b),hash=digest(b)) for i,b in enumerate(data,1)]
    if plan.get('layout')=='single':
        require(len({tuple(p['size']) for p in meta})==1,'同一期独立图片须使用相同尺寸')
        require(all(len(page)==1 for page in plan['pages']),'每张只能有一个分镜')
    require(len(set(p['hash'] for p in meta))==len(files),'有重复页')
    r=d/('v%03d'%(len(list(d.glob('v[0-9]*')))+1));r.mkdir()
    for page,b in zip(meta,data):save(r/page['file'],b)
    save(r/'manifest.json',dict(pages=meta,**{k:digest((d/k).read_bytes()) for k in ['plan.json','cast.json']}))
    save(r/'review-template.json',review_template(plan))
    return r

def verify(d):
    a=load(d/'archive.json');r=d/a['version'];m=integrity(d,r)
    require(a['pages']==m['pages'],'归档清单不一致')
    review=(r/'review.json').read_bytes()
    require(digest(review)==a['review_hash'] and not inspect(load(d/'plan.json'),json.loads(review)),'审核记录异常')
    for p in a['pages']:require(digest((d/p['file']).read_bytes())==p['hash'],'归档图变更')
    for obj in [load(d/'cast.json'),*load(d/'cast.json')['people'].values()]:
        if ref:=obj.get('reference'):
            require(digest((d.parents[1]/ref).read_bytes())==Path(ref).stem,'参考图变更')
    return d.name+' OK'

def shelf(base):
    rows=history(base)
    save(base/'index.json',rows)
    esc=html.escape
    page="""<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>CoupleToon · 连载书架</title>
<style>body{margin:auto;max-width:980px;background:#fbf6ed;color:#253f3c;font:17px/1.6 system-ui;padding:5vw}small{color:#964432;font-weight:bold;letter-spacing:.14em}h1{margin:6px 0 18px}input{width:100%;font:inherit;box-sizing:border-box;border:1px solid #b4bdb2;padding:10px 16px;border-radius:12px}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:24px;margin-top:26px}img{width:100%;border-radius:14px}a{color:inherit}h2{font-size:1.25em;margin:6px 0}p{margin:0 0 12px}footer{margin-top:24px}</style>
<small>COUPLETOON　/　漫画日记</small><h1>"""+esc(latest(base/'cast')['series'])+"""</h1><input type="search" placeholder="查找期号、人物、对白或故事" aria-label="检索连载"><main>"""
    for row in rows:
        n=row['number'];d=base/'issues'/n
        text=pretty(load(d/'plan.json'))+pretty(load(d/'cast.json'))
        page+=f'<article data-search="{esc(text)}"><small>第 {n} 期</small><h2>'+esc(row['title'])+'</h2><p>'+esc(row['summary'])+'</p>'
        for j in range(1,len(row['pages'])+1):
            src=f'issues/{n}/{j:02d}.png'
            page+=f'<a href="{src}"><img loading="lazy" alt="第 {n} 期第 {j} 页" src="{src}"></a>'
        page+=f'<a href="issues/{n}/entry.md">查看分镜</a></article>'
    page+="""</main><footer>点击画面阅读原图</footer><script>document.querySelector('input').oninput=e=>{let count=0;for(const a of document.querySelectorAll('article')){a.hidden=!(a.textContent+a.dataset.search).toLowerCase().includes(e.target.value.toLowerCase().trim());if(!a.hidden)count++}document.querySelector('footer').textContent=count?'找到 '+count+' 期':'没有找到，换个词试试'}</script></html>"""
    save(base/'index.html',page)
    return str(base/'index.html')

def run():
    parser=argparse.ArgumentParser(description='CoupleToon 3.1 • use a separate project directory')
    parser.add_argument('--root',type=Path,default=Path('library'))
    parser.add_argument('series');sub=parser.add_subparsers(dest='cmd',required=True)
    for k in ['cast','new','review','submit','archive','search','context','list','verify','shelf','edit','outfit','wear','lookbook','scene','preview','shots']:
        a=sub.add_parser(k)
        if k in ['review','submit','archive','shots']:a.add_argument('issue',type=int)
        if k in ['cast','new','review','preview']:a.add_argument('json')
        if k=='submit':a.add_argument('pages',nargs='+')
        if k=='edit':a.add_argument('target',type=Path)
        if k=='wear':a.add_argument('json',type=Path)
        if k in ('search','outfit','scene'):a.add_argument('keyword',nargs='?',default='')
    x=parser.parse_args();b=x.root/valid_id(x.series);cmd=x.cmd
    if cmd=='cast':return put_cast(b,x.json)
    require((b/'cast').is_dir(),'先导入角色档案')
    if cmd=='scene':
        items=scenes.catalog(b)
        if not x.keyword:return {k:v['name'] for k,v in items.items()}
        code=scenes.choose(items,x.keyword)
        if not code:return dict(scene_id=None)
        item=items[code]
        scenes.checked(b/'scenes',code,item)
        return dict(scene_id=code,card=str((b/'scenes'/item['image']).resolve()),**item)
    if cmd in ('outfit','wear','lookbook'):
        data=wardrobe.catalog(b)
        folder=b/'wardrobe'
        cast=latest(b/'cast')
        if cmd=='wear':
            item=load(x.json)
            code=item.pop('id')
            require(re.fullmatch('W[0-9]{2,4}',code) and code not in data.get('items',{}),'编号无效或已存在')
            require(string(item['name']) and item['clothes'] and all(k in cast['people'] and string(v) for k,v in item['clothes'].items()),'检查服装与角色')
            require(item['tags'] and all(string(k) and type(v)==int and 0<v<100 for k,v in item['tags'].items()),'标签权重须为 1–99')
            blob=(x.json.parent/item['image']).read_bytes()
            size=png(blob)
            require(not (folder/(code+'.png')).exists(),'同名文件已存在')
            if not data:data=dict(default=code,items={})
            item.update(image=code+'.png',sha256=digest(blob),size=size)
            data['items'][code]=item
            save(folder/item['image'],blob)
            save(folder/'index.json',data)
        require(data,'本系列尚无衣橱')
        if cmd=='outfit':
            if not x.keyword:return {k:v['name'] for k,v in data['items'].items()}
            code,why=wardrobe.select(data,x.keyword)
            item=data['items'][code]
            wardrobe.checked(folder,item)
            return dict(id=code,reason=why,card=str((folder/item['image']).resolve()),**item)
        for item in data['items'].values():wardrobe.checked(folder,item)
        save(folder/'index.html',wardrobe.gallery(folder,data,cast))
        return str(folder/'index.html')
    if cmd=='shelf':return shelf(b)
    if cmd=='edit':
        c=latest(b/'cast')
        for part in [c,*c['people'].values(),*cinema.stages(c)]:
            if part.get('reference'):part['reference']=os.path.relpath(b/part['reference'],x.target.parent)
        with x.target.open('x',encoding='utf8') as f:f.write(pretty(c))
        return str(x.target)
    if cmd in ('preview','shots'):
        if cmd=='preview':
            plan,_,_,_=prepare(b,x.json)
            folder=b
        else:
            folder=b/'issues'/f'{x.issue:03d}'
            plan=load(folder/'plan.json')
        require(plan.get('mode')=='cinema','仅适用于真人电影模式')
        return cinema.cards(b,plan,folder)
    if cmd=='new':return start(b,x.json)
    if cmd=='context':return dict(cast=latest(b/'cast'),scenes={k:v['name'] for k,v in scenes.catalog(b).items()},wardrobe={k:v['name'] for k,v in wardrobe.catalog(b).get('items',{}).items()},recent=history(b)[-3:],versions=len(file_list(b/'cast')),root=str(b.resolve()))
    if cmd=='search':return history(b,x.keyword)
    if cmd=='list':return [[d.name,load(d/'plan.json')['title'],'已归档' if (d/'archive.json').exists() else '草稿'] for d in issues(b)]
    if cmd=='verify':return [verify(d) for d in issues(b) if (d/'archive.json').exists()]
    d=b/'issues'/f'{x.issue:03d}'
    require(d.is_dir() and not (d/'archive.json').exists(),'期号不存在或已归档')
    if cmd=='submit':return str(submit(d,x.pages))
    versions=sorted(d.glob('v[0-9]*'));require(versions,'请先提交图稿')
    r=versions[-1];m=integrity(d,r);plan=load(d/'plan.json')
    if cmd=='review':
        report=load(x.json);errors=inspect(plan,report)
        require(not (r/'review.json').exists(),'已有审核记录，请用 submit 新建版本')
        save(r/'review.json',report)
        save(r/'result.json',dict(passed=not errors,issues=errors))
        if errors:
            save(r/'repair.md','# 仅修复下列问题，保留其他格的构图、角色和对白\n\n'+'\n'.join('- '+e for e in errors))
            raise ValueError('\n'.join(errors))
        return '审核记录与分镜一致'
    require((r/'result.json').exists() and load(r/'result.json')['passed'],'未通过审核')
    require(not inspect(plan,load(r/'review.json')),'仍有未修复问题')
    for page in m['pages']:save(d/page['file'],(r/page['file']).read_bytes())
    summary='# '+d.name+' · '+plan['title']+'\n\n'+plan['summary']+'\n'
    for i,page in enumerate(plan['pages'],1):
        summary+=f'\n## 第 {i} 页\n\n'+'\n'.join(f"{j}. {p['shot']}　{' / '.join(p['text'])}" for j,p in enumerate(page,1))+'\n'
    save(d/'entry.md',summary+'\n后续线索　'+plan.get('hook','')+'\n')
    if plan.get('layout')=='single':
        from zipfile import ZipFile
        caption=plan.get('caption') or plan['title']
        save(d/'caption.txt',caption)
        with ZipFile(d/'social.zip','w') as z:
            for page in m['pages']:z.write(d/page['file'],d.name+'-'+page['file'])
            z.writestr('caption.txt',caption)
    save(d/'archive.json',dict(version=r.name,pages=m['pages'],review_hash=digest((r/'review.json').read_bytes()),time=datetime.now(timezone.utc).isoformat()))
    shelf(b)
    return verify(d)

if __name__=='__main__':
    try:print(pretty(run()).strip())
    except (ValueError,TypeError,KeyError,OSError,IndexError,struct.error,zlib.error) as error:sys.exit('CoupleToon · '+str(error))
