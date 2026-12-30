"""Compile live-action shots from the series cast. No network or image synthesis."""
import hashlib
import re
from pathlib import Path

MODE = 'cinema'
CHECKS = dict(face='脸型、眉眼和左右标志', age='年龄变化', styling='发妆、体型和衣着',
              period='年代和道具', camera='机位、光线和视线', realism='真人肤质和自然表情')
LENSES = {'建立':'24mm 全景，交代人物与空间', '行动':'35mm 中景，保留手部与道具',
          '对话':'50mm 平视近景，保持对话视线', '情绪':'85mm 人像特写，眼神清晰',
          '细节':'90mm 物件特写，保留接触点'}

def need(condition, message):
    if not condition:
        raise ValueError('真人电影漫画 · ' + message)

def words(value):
    return isinstance(value, str) and bool(value.strip())

def stages(cast):
    if cast.get('mode') == MODE:
        for actor in cast['people'].values():
            yield from actor['stages']

def ranges(rows):
    need(isinstance(rows,list) and rows,'需要连续年代设定')
    end = None
    for row in rows:
        need(isinstance(row,dict) and all(type(row.get(k)) is int for k in ('start','end'))
             and row['end'] >= row['start'] and (end is None or row['start']==end+1),
             '年份须为整数，按顺序排列，不能重叠或断档')
        end = row['end']

def validate(c):
    if c.get('mode') != MODE:
        return
    ranges(c.get('eras'))
    for e in c['eras']:
        need(words(e.get('world')) and words(e.get('light')),'补齐时代环境与光线')
        need(isinstance(e.get('avoid',[]),list) and all(map(words,e.get('avoid',[]))),'检查年代排除词')
    for key,a in c['people'].items():
        need(words(a.get('reference')) and words(a.get('signature')),key+' 缺少定妆照或识别特征')
        need(type(a.get('birth_year',0)) is int and isinstance(a.get('dated',{}),dict)
             and all(map(words,a.get('dated',{}).values())),key+' 检查出生年与年份细节')
        ranges(a.get('stages'))
        for row in a['stages']:
            need(all(words(row.get(k)) for k in ('age','hair','body','clothes')),key+' 缺少年龄、发妆、体态或服装')
            if 'reference' in row:
                need(words(row['reference']),key+' 阶段定妆图路径无效')

def select(rows, year, label):
    for row in rows:
        if row['start'] <= year <= row['end']:
            return row
    raise ValueError(f'{label} 缺少 {year} 年设定')

def check_ref(base, rel):
    need(re.fullmatch(r'refs/[0-9a-f]{64}\.(png|jpg)',rel),'定妆图须先用 cast 导入')
    f = base / rel
    need(f.is_file() and hashlib.sha256(f.read_bytes()).hexdigest()==f.stem, '定妆图缺失或发生变更 '+rel)
    return str(f.resolve())

def compile_shots(base,c,p):
    need(c.get('mode')==MODE,'请先建立真人电影角色档案')
    validate(c)
    need(p.get('layout','single')=='single','使用逐镜独立出图')
    people = c['people']
    allowed = p['cast_ids']
    need(isinstance(allowed,list) and allowed and set(allowed)<=people.keys(),'检查 cast_ids')
    need(p['pages'] and all(isinstance(page,list) and page for page in p['pages']),'缺少分镜')
    result = []
    seen = set()
    for page in p['pages']:
        for s in page:
            i = len(result)+1
            label = f'镜 {i} '
            year = s.get('year',p.get('year'))
            need(type(year) is int,label+'缺少年份')
            era = select(c['eras'],year,'场景')
            ids = s.get('visible', allowed if len(allowed)==1 else None)
            need(isinstance(ids,list) and len(set(ids))==len(ids) and set(ids)<=set(allowed),label+'明确 visible 出镜人物，空镜填 []')
            place = s.get('location',p.get('setting'))
            need(words(place) and words(s.get('shot')),label+'缺少地点或动作')
            where = ' '.join(filter(None,[place,s.get('time_of_day'),s.get('weather')]))
            lens = s.get('camera','细节' if not ids else '对话' if s.get('text') else '行动')
            need(words(lens),label+'缺少镜头')
            light = s.get('lighting',era['light'])
            need(words(light),label+'缺少光线')
            clothes = p.get('looks',{}).get(s.get('outfit'),{}).get('clothes',{})
            style = s.get('styling',{})
            need(isinstance(style,dict) and style.keys()<=set(ids) and all(map(words,style.values())),label+'逐人造型必须对应出镜角色')
            grooming=s.get('grooming',{})
            need(isinstance(grooming,dict) and grooming.keys()<=set(ids) and all(map(words,grooming.values())),label+'检查发妆')
            refs,actors = [],[]
            for key in ids:
                a = people[key]
                row = select(a['stages'],year,a['name'])
                ref = row.get('reference',a['reference'])
                if ref not in seen:
                    check_ref(base,ref)
                    seen.add(ref)
                need(ref not in refs,label+'多人镜头不能共用同一张个人定妆照')
                refs.append(ref)
                outfit = style.get(key) or clothes.get(key) or row['clothes']
                age = row['age']
                if 'birth_year' in a:
                    age = f"当年满{year-a['birth_year']}岁"
                if 'dated' in a:
                    age += '，'+a['dated'][str(year)] if str(year) in a['dated'] else ''
                actors.append(f"图{len(refs)} {a['name']}（{age}）｜"+'。'.join(
                    [a['look'],a['signature'],row['body'],grooming.get(key,row['hair']),outfit]))
            scene = p.get('scene_refs',{}).get(s.get('scene_id'),{})
            anchors = scene.get('anchors','')
            if isinstance(anchors,list):
                anchors='、'.join(anchors)
            need(isinstance(s.get('space',''),str),'留白说明须为文字')
            need(isinstance(s.get('text'),list),'缺少 text 数组')
            action = '。'.join([where,anchors,s['shot'],*actors])
            for term in era.get('avoid',[]):
                need(term not in action,label+'核对年代道具 '+term)
            prompt = '\n'.join([f"亚洲真人电影剧照，{p.get('aspect','4:5')} 独立单幅无字底图。真实肤质，保留自然不对称，无插画感、无磨皮。人脸参考按顺序对应，保持本人左右。",
                f"{year}年 {where}。{era['world']}。{anchors}",
                *actors, f"{LENSES.get(lens,lens)}。{light}。{s['shot']}",
                '保留动作和视线，给后排字留空间。'+s.get('space','')])
            s['cinema'] = dict(year=year, visible=ids, references=refs, prompt=prompt)
            result.append(s['cinema'])
    return result

def cards(base,p,folder):
    """Resolve face references and existing wardrobe/location cards for an actual tool call."""
    import wardrobe, scenes
    result = []
    faces = {}
    for page in p['pages']:
        for s in page:
            item=s['cinema']
            need(len(item['references'])==len(item['visible']),'镜头缺少角色参考')
            paths=[]
            for ref in item['references']:
                if ref not in faces:
                    faces[ref]=check_ref(base,ref)
                paths.append(faces[ref])
            prompt=item['prompt']
            for code,bag,sub in [('outfit','looks','wardrobe'),('scene_id','scene_refs','scenes')]:
                key=s.get(code)
                card=p.get(bag,{}).get(key)
                if card:
                    loc=folder/sub
                    if sub=='wardrobe':
                        wardrobe.checked(loc,card)
                    else:
                        scenes.checked(loc,key,card)
                    paths.append(str((loc/card['image']).resolve()))
                    prompt+=f"\n图{len(paths)}仅参考"+('服装' if sub=='wardrobe' else '场景')
            result.append(dict(number=len(result)+1,year=item['year'],visible=item['visible'],
                               referenced_image_paths=paths,prompt=prompt,text=s['text']))
    return result

def review(panel,obs):
    errors=[]
    checks=obs.get('cinema',{})
    for k,name in CHECKS.items():
        if not isinstance(checks,dict) or checks.get(k) is not True:
            errors.append('请复核'+name)
    evidence=obs.get('faces',{})
    for key in panel['cinema']['visible']:
        if not isinstance(evidence,dict) or not words(evidence.get(key)):
            errors.append('缺少角色目视依据 '+key)
    return errors
