"""Local lookbook. Metadata lives alongside the series, independent of the skill."""
import re, json, hashlib, html
from pathlib import Path

def catalog(base):
    p=base/'wardrobe/index.json'
    if not p.exists():return {}
    data=json.loads(p.read_text(encoding='utf8'))
    items=data['items']
    if data['default'] not in items:raise ValueError('衣橱缺少默认款')
    for code,look in items.items():
        if not re.fullmatch('W[0-9]{2,4}',code) or look['image']!=code+'.png':
            raise ValueError('无效穿搭卡 '+code)
    return data

def select(data,story,override=None):
    looks=data['items']
    explicit=override or next(iter(re.findall(r'(?<![A-Za-z0-9])W\d+(?!\d)',story.upper())),None)
    if explicit:
        code=explicit.upper()
        if code not in looks:raise ValueError('衣橱里没有 '+code)
        return code,'指定套装'
    best=(0,0)
    choice=data['default'],'默认搭配'
    for code,item in looks.items():
        hits=[t for t in item['tags'] if t in story]
        score=(100 if item['name'] in story else max([item['tags'][t] for t in hits]+[0]),len(hits))
        if score>best:
            best=score
            choice=code,'、'.join(hits) or item['name']
    return choice

def checked(folder,item):
    if not re.fullmatch(r'W[0-9]{2,4}\.png',item['image']):raise ValueError('无效的穿搭卡路径')
    b=(folder/item['image']).read_bytes()
    if hashlib.sha256(b).hexdigest()!=item['sha256']:raise ValueError('穿搭卡已变化 '+item['image'])
    return b

def lock(base,p):
    data=catalog(base)
    panels=[shot for page in p['pages'] for shot in page]
    if not data:
        if p.get('outfit') or any('outfit' in s or 'change' in s for s in panels):
            raise ValueError('请先建立本系列衣橱')
        return {}
    # Detect explicit positive costume transitions, never incidental mentions.
    for shot in panels:
        if 'change' in shot or 'outfit' in shot:
            continue
        change=re.search(r'(?:^|[，。；：、]|两人|他们|一起|都|已经|终于|回家后|随后|接着|回到家)(?:换上了?|换成了?|换回了?)([^，。；]+)',shot['shot'])
        if change:
            phrase=change.group(1)
            if select(data,phrase)[1]!='默认搭配':
                shot['change']=phrase
    # Later scenes must not leak backwards into the opening look.
    cut=next((n for n,s in enumerate(panels) if n and ('change' in s or 'outfit' in s)),len(panels))
    story=p.get('setting') or ' '.join(([p['title'],p['summary']] if cut==len(panels) else [])+[s['shot'] for s in panels[:cut]])
    code,reason=select(data,story,p.get('outfit'))
    cards={}
    p['looks']={}
    for s in panels:
        if 'change' in s or 'outfit' in s:
            code,reason=select(data,s.get('change') or s['shot'],s.get('outfit'))
        s['outfit']=code
        s['outfit_reason']=reason
        reason='沿用上一镜'
        if code not in p['looks']:
            item=data['items'][code]
            cards[item['image']]=checked(base/'wardrobe',item)
            p['looks'][code]=item
    return cards

def gallery(folder,data,cast):
    esc=html.escape
    title=esc(cast['series'])
    out=f'''<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{title} · 双人衣橱</title>
<style>body{{background:#fff9f3;color:#49281e;margin:4vw auto;width:92%;max-width:1100px;font:16px/1.55 system-ui}}small{{color:#93552e;letter-spacing:.18em}}h1,h2{{margin:.25em 0}}main{{display:grid;gap:30px 22px;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr))}}img{{display:block;width:100%;border-radius:16px}}h2{{font-size:19px}}p{{margin:4px 0}}a{{color:inherit}}input{{font:inherit;padding:10px 16px;border-radius:12px;border:1px solid #c8ac95;width:100%;box-sizing:border-box;margin:14px 0 26px}}</style>
<small>COUPLETOON　/　WARDROBE</small><h1>{title} · 双人衣橱</h1>共 {len(data['items'])} 套　点击图片查看独立原图
<input type="search" aria-label="筛选穿搭" placeholder="搜索编号、场景或衣服，例如 下雪、W07、针织"><main>'''
    for code,item in data['items'].items():
        title=esc(item['name'])
        out+=f'<article data-tags="{esc(" ".join(item["tags"]))}"><a href="{code}.png"><img alt="{title}" src="{code}.png"></a><h2>{code}　{title}</h2>'
        for key,desc in item['clothes'].items():
            out+='<p><b>'+esc(cast['people'][key]['name'])+'</b>　'+esc(desc)+'</p>'
        out+='</article>'
    return out+'''</main><script>document.querySelector("input").oninput=e=>{for(const a of document.querySelectorAll("article"))a.hidden=!(a.textContent+a.dataset.tags).toLowerCase().includes(e.target.value.trim().toLowerCase())}</script></html>'''
