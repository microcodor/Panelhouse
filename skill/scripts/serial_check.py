"""Check structural evidence for a continuous-story pilot. Does not judge artwork."""
import json,sys
from pathlib import Path
FIELDS='background motive cause emotion bridge standalone ending'.split()
def check(plan,previous=None):
    pages=plan['pages']; n=len(pages); record=plan['narrative']
    def need(ok,key):
        if not ok: raise ValueError(f"{plan.get('episode_id','?')} · {key}")
    def phrase(x):return isinstance(x,str) and bool(x.strip())
    need(n and all(len(row)==1 and phrase(row[0]['shot']) and isinstance(row[0]['text'],list) and all('：' in s and all(map(phrase,s.split('：',1))) for s in row[0]['text']) for row in pages),'分镜或对白格式')
    for k in FIELDS:
        v=record[k];frames=v['frames']
        need(phrase(v['evidence']) and isinstance(frames,list) and frames and all(type(i)==int and 1<=i<=n for i in frames) and sorted(set(frames))==frames,k)
        if k in ('cause','emotion','standalone','ending') and n>1:need(len(frames)>1,k+' 缺少前后依据')
    need(record['ending']['frames'][-1]==n,'末镜缺失')
    need(all(phrase(record.get(k)) for k in ('incoming','outgoing')),'缺少交接')
    if previous is not None:need(previous==record['incoming'],'与前集交接不符')
    return record['outgoing']
if __name__=='__main__':
    if len(sys.argv)<2:sys.exit('请按集序传入 plan.json 路径')
    prev=None
    for f in sys.argv[1:]:
        plan=json.loads(Path(f).read_text(encoding='utf-8'))
        prev=check(plan,prev)
        print(plan.get('episode_id'),len(plan['pages']),'张 · 七项记录齐全')
