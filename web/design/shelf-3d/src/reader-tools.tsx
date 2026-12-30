import {useEffect,useRef,useState} from 'react'
import type {Chapter,Mark} from './book-reader'
import type {Volume} from './library'

export const layouts={auto:'自动',single:'单页',spread:'双页'} as const
export type Layout=keyof typeof layouts
export const novelFonts={song:'宋体',sans:'苹方',kai:'楷体'} as const
export type NovelFont=keyof typeof novelFonts
export type ReaderPreferences={layout:Layout;light:number;novelFont:NovelFont}
const preferenceKey='panelhouse-reader-display-v1'

export function readReaderPreferences():ReaderPreferences{
 try{
  const saved=JSON.parse(localStorage.getItem(preferenceKey)||'null')
  if(saved){
   const layout:Layout=Object.hasOwn(layouts,saved.layout)?saved.layout:'auto'
   const novelFont:NovelFont=Object.hasOwn(novelFonts,saved.novelFont)?saved.novelFont:'song'
   return {layout,light:Number.isFinite(saved.light)?Math.max(0,Math.min(100,saved.light)):70,novelFont}
  }
 }catch{}
 return {layout:'auto',light:70,novelFont:'song'}
}

export function saveReaderPreferences(value:ReaderPreferences){
 try{localStorage.setItem(preferenceKey,JSON.stringify(value))}catch{}
}

const icons={
 contents:'M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11',
 search:'M21 21l-5-5m2-5a7 7 0 1 1-14 0 7 7 0 0 1 14 0z',
 display:'M12 3v2m0 14v2M3 12h2m14 0h2M5.6 5.6l1.5 1.5m9.8 9.8 1.5 1.5m0-12.8-1.5 1.5m-9.8 9.8-1.5 1.5M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0z',
 bookmark:'M6 5a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v15l-6-4-6 4z',
}
function Icon({name,filled=false}:{name:keyof typeof icons;filled?:boolean}){
 return <svg viewBox="0 0 24 24" width="18" height="18" fill={filled?'currentColor':'none'} stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icons[name]}/></svg>
}
export type ReaderPanel='contents'|'search'|'display'|'bookmarks'
export function ReaderTools({panel,onPanel,chapters,volumes,chapter,unit,prefs,onPrefs,pins,pinned,onPin,onJump}:{
 panel:ReaderPanel|null;onPanel:(panel:ReaderPanel|null)=>void;chapters:Chapter[];volumes:Volume[];chapter:number;unit:'章'|'集';
 prefs:ReaderPreferences;onPrefs:(prefs:ReaderPreferences)=>void;pins:Mark[];pinned:boolean;onPin:()=>void;onJump:(chapter:number,page?:number)=>void
}){
 const panelNames={contents:'目录',search:unit==='章'?'搜索章节':'搜索分集',display:'阅读设置',bookmarks:'我的书签'}
 const [query,setQuery]=useState('')
 const trigger=useRef<HTMLButtonElement|null>(null)
 const section=useRef<HTMLElement>(null)
 useEffect(()=>{
  if(!panel)return
  const focus=section.current?.querySelector<HTMLElement>('[data-initial-focus]')
  focus?.focus({preventScroll:true})
  section.current?.querySelector('[aria-current=true]')?.scrollIntoView({block:'nearest'})
  const outside=(event:PointerEvent)=>{
   if(event.target instanceof Element&&!event.target.closest('.reader-tools'))onPanel(null)
  }
  window.addEventListener('pointerdown',outside)
  return ()=>window.removeEventListener('pointerdown',outside)
 },[panel,onPanel])

 const rows=chapters.map((row,index)=>({row,index}))
 const groups=volumes.length?volumes.map(volume=>({
  title:unit==='章'?volume.title:'第 '+volume.number+' 季 · '+volume.title,
  rows:rows.slice(chapters.findIndex(row=>row.code===volume.start),chapters.findIndex(row=>row.code===volume.end)+1),
 })).filter(group=>group.rows.length):[{title:'',rows}]
 const keyword=query.trim().toLocaleLowerCase()
 const results=keyword?rows.filter(({row})=>row.code.toLocaleLowerCase().includes(keyword)||row.title.toLocaleLowerCase().includes(keyword)):[]
 function close(){onPanel(null);trigger.current?.focus()}
 function choose(index:number,page?:number){close();onJump(index,page)}
 function renderRow({row,index}:(typeof rows)[number]){
  return <button className="reader-row" key={row.code} type="button" aria-current={index===chapter} onClick={()=>choose(index)}>
   <span className="reader-row-index">{row.code}</span><span>{row.title}</span>{index===chapter&&<span className="reader-current">正在读</span>}
  </button>
 }
 return <div className="reader-tools">
  <div className="reader-tool-buttons" aria-label="阅读工具" role="group">
   {(['contents','search','display','bookmarks'] as const).map(id=><button type="button" key={id} className="reader-tool"
    aria-label={panelNames[id]} aria-expanded={panel===id} aria-controls={panel===id?'reader-tool-panel':undefined} title={panelNames[id]}
    onClick={event=>{trigger.current=event.currentTarget;onPanel(panel===id?null:id)}}>
    <Icon name={id==='bookmarks'?'bookmark':id} filled={id==='bookmarks'&&pinned}/>
   </button>)}
  </div>
  {panel&&<section className="reader-panel" id="reader-tool-panel" ref={section} aria-label={panelNames[panel]}>
   <div className="reader-panel-title"><h2>{panelNames[panel]}</h2><button type="button" className="reader-tool" data-initial-focus={panel==='search'?undefined:''} aria-label="关闭阅读工具" onClick={close}>×</button></div>
   {panel==='contents'&&<div className="reader-panel-list">
    {groups.map(group=><div key={group.title}>{group.title&&<h3>{group.title}</h3>}{group.rows.map(renderRow)}</div>)}
   </div>}
   {panel==='search'&&<>
    <form onSubmit={event=>{event.preventDefault();if(results.length)choose(results[0].index)}}>
     <input type="search" aria-label={'搜索'+unit+'号或标题'} placeholder={'输入'+unit+'号或标题'} value={query} onChange={event=>setQuery(event.target.value)} data-initial-focus=""/>
    </form>
    <div className="reader-panel-list">{results.map(renderRow)}</div>
    {keyword&&!results.length&&<p className="reader-panel-note" role="status">没有匹配的{unit==='章'?'章节':'分集'}</p>}
   </>}
   {panel==='display'&&<div className="reader-display">
    <div className="reader-layouts" role="group" aria-label="画幅">
     {(Object.keys(layouts) as Layout[]).map(layout=><button type="button" key={layout} aria-pressed={prefs.layout===layout} onClick={()=>onPrefs({...prefs,layout})}>{layouts[layout]}</button>)}
    </div>
    {unit==='章'&&<div className="reader-fonts">
     <span id="reader-font-label">正文字体</span>
     <div className="reader-layouts" role="group" aria-labelledby="reader-font-label">
      {(Object.keys(novelFonts) as NovelFont[]).map(font=><button type="button" key={font}
       aria-pressed={prefs.novelFont===font} onClick={()=>onPrefs({...prefs,novelFont:font})}>
       <span className="font-sample" data-novel-font={font} aria-hidden="true">京墨</span>
       {novelFonts[font]}
      </button>)}
     </div>
    </div>}
    <label>阅读灯 <output>{prefs.light}%</output><input type="range" min="0" max="100" value={prefs.light} onChange={event=>onPrefs({...prefs,light:event.target.valueAsNumber})}/></label>
   </div>}
   {panel==='bookmarks'&&<>
    <button type="button" className="reader-pin-action" aria-pressed={pinned} onClick={onPin}><Icon name="bookmark" filled={pinned}/>{pinned?'移除本页书签':'为本页添加书签'}</button>
    <div className="reader-panel-list">{pins.map(mark=>{
     const index=chapters.findIndex(row=>row.code===mark.chapter)
     return <button className="reader-row" type="button" key={mark.chapter+'/'+mark.page} onClick={()=>choose(index,mark.page)}>
      <span className="reader-row-index">{mark.chapter}</span><span>{chapters[index].title}</span><span className="reader-current">第 {mark.page+1} 页</span>
     </button>
    })}</div>
    {!pins.length&&<p className="reader-panel-note">还没有添加书签</p>}
   </>}
  </section>}
 </div>
}
