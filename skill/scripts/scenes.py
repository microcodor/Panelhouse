"""Per-series location references and continuity for single-panel comics."""
import hashlib
import json
import re

CODE = re.compile(r'S[0-9]{2,4}')
AWAY = ('超市','公园','咖啡店','咖啡厅','办公室','公司','街道','街头','海边','地铁','电影院','商场','餐馆','酒店','学校','户外','车站','电梯','楼下','路上','外景','餐厅外')
DAY = ('清晨','早晨','早上','上午','中午','午后','下午','傍晚','黄昏','晚上','夜晚','深夜','凌晨')
WEATHER = ('晴天','下雨','雨天','阴天','下雪','雪天','大雨','小雨','暴雨','雨后','放晴')

def catalog(base):
    path = base/'scenes/index.json'
    if not path.is_file():
        return {}
    items = json.loads(path.read_text(encoding='utf8'))['items']
    for code, item in items.items():
        if not CODE.fullmatch(code) or item['image'] != code+'.png':
            raise ValueError('场景编号或文件名无效 '+code)
        if not item['name'] or not item['anchors'] or not item['tags']:
            raise ValueError('缺少场景定位信息 '+code)
    return items

def checked(folder, code, item):
    if not CODE.fullmatch(code) or item['image'] != code+'.png':
        raise ValueError('无效的场景卡路径')
    data = (folder/item['image']).read_bytes()
    if hashlib.sha256(data).hexdigest() != item['sha256']:
        raise ValueError('场景卡发生变化 '+code)
    return data

def choose(items, text, previous=None):
    """Explicit location wins over associations. An unrelated location clears the previous set."""
    if CODE.fullmatch(text.upper()):
        if text.upper() not in items:
            raise ValueError('没有场景卡 '+text)
        return text.upper()
    places = [(text.rfind(item['name']), code) for code,item in items.items()]
    places.extend((text.rfind(word),'') for word in AWAY)
    pos, code = max(places)
    if pos >= 0:
        return code or None
    hits = [(len(word),text.rfind(word),k) for k,v in items.items() for word in v['tags'] if word and word in text]
    return max(hits)[2] if hits else previous

def cue(text, terms, prior):
    matches = [(text.rfind(t),t) for t in terms if t in text]
    return max(matches)[1] if matches else prior

def lock(base, plan):
    items = catalog(base)
    panels = [s for page in plan['pages'] for s in page]
    if not items:
        if any('scene_id' in s for s in [plan]+panels):
            raise ValueError('本系列尚未建立场景库')
        return {}
    setting = plan.get('setting','')
    current = choose(items,setting)
    time = plan.get('time_of_day') or cue(setting,DAY,'')
    weather = plan.get('weather') or cue(setting,WEATHER,'')
    refs, cards = {}, {}
    for n,s in enumerate(panels):
        shot = s['shot']
        explicit = s.get('scene_id',plan.get('scene_id') if n==0 else None)
        if explicit is not None:
            current = None if explicit=='new' else explicit.upper()
            if current is not None and current not in items:
                raise ValueError('没有场景卡 '+current)
        else:
            current = choose(items,shot,current)
        time = s.get('time_of_day') or cue(shot,DAY,time)
        weather = s.get('weather') or cue(shot,WEATHER,weather)
        if time:s['time_of_day']=time
        if weather:s['weather']=weather
        if not current:
            continue
        s['scene_id'] = current
        if current not in refs:
            item = items[current]
            cards[item['image']] = checked(base/'scenes',current,item)
            refs[current] = item
    if refs:
        plan['scene_refs']=refs
    return cards
