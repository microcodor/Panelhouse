import {useEffect,useMemo,useRef,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {makeShelf} from './shelf'
import './style.css'
import {BookReader,type Chapter,type Mark} from './book-reader'
import type {Edition} from './edition'

import {loadLibrary,loadChapters,makeCabinets,readingLink,writeReadingLink,type ReadingLink,type ShelfEntry,type Work} from './library'
import {exportMarks,importMarks,readMarks,saveMark} from './bookmarks'
import {savedShelfTheme,saveShelfTheme,shelfThemeIds,shelfThemes} from './shelf-themes'

type BookSession = {entry:ShelfEntry;edition:Edition;chapters:Chapter[];initial?:Mark;direct:boolean}

function positionFor({work,volume}:ShelfEntry,chapters:Chapter[]):Mark|undefined{
 const saved=readMarks()[work.id]
 if(!volume)return saved
 if(!saved)return
 const start=chapters.findIndex(row=>row.code===volume.start)
 const end=chapters.findIndex(row=>row.code===volume.end)
 const index=chapters.findIndex(row=>row.code===saved.chapter)
 if(start>=0&&index>=start&&index<=end)return saved
}
function matchesQuery({title,work,volume}:ShelfEntry,query:string){
 return [title,work.author,volume?.title??''].join(' ').toLowerCase().includes(query)
}
function App({works}:{works:Work[]}){
 const cabinets=useMemo(()=>makeCabinets(works),[works])
 const [route,setRoute]=useState(readingLink)
 const [notice,setNotice]=useState('')
 const [loading,setLoading]=useState(false)
 const [bookmarkNotice,setBookmarkNotice]=useState('')
 const [themeId,setThemeId]=useState(savedShelfTheme)
 const request=useRef(0)
 const activeLink=useRef(false)
 const workIds=useMemo(()=>new Set(works.map(work=>work.id)),[works])
 const [query,setQuery]=useState('')
 const [fallback,setFallback]=useState(false)
 const [cabinet,setCabinet]=useState(()=>Math.max(0,cabinets.findIndex(rows=>rows.some(row=>!row.volume&&row.work.id===route?.work))))
 const [reading,setReading]=useState<BookSession|null>(null)
 const host=useRef<HTMLDivElement>(null)
 const shelf=useRef<ReturnType<typeof makeShelf>|null>(null)
 const trigger=useRef<HTMLElement|null>(null)
 const search=query.trim().toLowerCase()
 const entries=cabinets[cabinet]
 const matches=entries.filter(entry=>matchesQuery(entry,search))
 const resultCount=search?cabinets.flat().filter(entry=>matchesQuery(entry,search)).length:0
 function switchCabinet(index:number){
  request.current++
  setLoading(false)
  setNotice('')
  setCabinet(index)
 }
 function updateQuery(value:string){
  setQuery(value)
  const match=value.trim().toLowerCase()
  if(match&&!entries.some(entry=>matchesQuery(entry,match))){
   const next=cabinets.findIndex(entries=>entries.some(entry=>matchesQuery(entry,match)))
   if(next>=0)switchCabinet(next)
  }
 }
 async function choose(id:string,button?:HTMLElement,direct?:ReadingLink){
  const entry=entries.find(row=>row.book.id===id)
  if(!entry)return
  const {book,work,volume,title}=entry
  if(!direct)setRoute(null)
  const token=++request.current
  setLoading(true)
  setNotice('')
  let chapters:Chapter[]
  try{
   chapters=await loadChapters(work)
   if(!chapters.length)throw new Error('没有正式分集')
  }catch{
   if(token===request.current){
    setLoading(false)
    setNotice('未能打开这部作品，请重新选书。')
   }
   return
  }
  if(token!==request.current)return
  setLoading(false)
  const selectedChapter=direct?.chapter&&chapters.find(chapter=>chapter.code===direct.chapter)
  if(direct?.chapter&&!selectedChapter){
   setNotice('这个链接指向的分集未上架。')
   return
  }
  const initial=selectedChapter?{chapter:selectedChapter.code,page:direct!.page}:positionFor(entry,chapters)
  activeLink.current=Boolean(direct)
  const section=host.current?.parentElement
  const rect=section?.getBoundingClientRect()
  if(rect&&(rect.bottom<100||rect.top>innerHeight-100))section?.scrollIntoView({block:'center'})
  trigger.current=button??host.current
  const taken=shelf.current?.take(id)
  const fallbackPose=()=>{
   const rect=(button??section)?.getBoundingClientRect()
   return {x:rect?rect.left+rect.width/2:innerWidth/2,y:rect?rect.top+rect.height/2:innerHeight/2,
    width:48,height:62,yaw:-12}
  }
  setReading({entry,chapters,initial,direct:Boolean(direct),edition:{
   title,author:work.author===work.title?'':work.author,description:volume?.title??work.description,
   label:volume?'《'+work.title+'》分季':work.kind,
   novel:work.novel,
   count:work.novel?work.chapterCount+' 章':volume&&volume.start!==volume.end?volume.start+'–'+volume.end+' 集':(volume?.count??work.chapterCount)+' 集',
   cover:taken?.cover??book.cover,color:book.color,from:taken?.from??fallbackPose(),
   home:()=>shelf.current?.pose(id,true)??fallbackPose()
  }})
 }
 useEffect(()=>{
  if(!host.current||!entries.length)return
  try{
   shelf.current=makeShelf(host.current,entries.map(entry=>entry.book),choose,themeId)
   setFallback(false)
  }catch{setFallback(true)}
  return ()=>{shelf.current?.dispose();shelf.current=null}
 },[cabinet,themeId])
 useEffect(()=>shelf.current?.filter(search?new Set(matches.map(entry=>entry.book.id)):null),[query,cabinet,themeId])
 useEffect(()=>{
  const changed=()=>{
   request.current++
   setLoading(false)
   shelf.current?.putBack()
   setReading(null)
   setRoute(readingLink())
  }
  window.addEventListener('hashchange',changed)
  return ()=>window.removeEventListener('hashchange',changed)
 },[])
 useEffect(()=>{
  if(!route)return
  const next=cabinets.findIndex(rows=>rows.some(row=>!row.volume&&row.work.id===route.work))
  if(next<0){setNotice('这个链接指向的作品未上架。');return}
  if(next!==cabinet){switchCabinet(next);return}
  void choose('work:'+route.work,undefined,route)
 },[route,cabinet])
 function finish(){
  shelf.current?.putBack()
  setReading(null)
  setRoute(null)
  if(activeLink.current){
   const url=new URL(location.href)
   url.hash=''
   history.replaceState(null,'',url)
  }
  requestAnimationFrame(()=>trigger.current?.focus({preventScroll:true}))
 }
 function mark(work:string,position:Mark){
  saveMark(work,position)
  writeReadingLink(work,position,activeLink.current)
  activeLink.current=true
 }
 return <>
 <main className={'library-home'+(fallback?' flat-home':'')} data-shelf-theme={themeId}>
  <header className="shelf-header">
   <h1>Panelhouse <span className="visually-hidden">藏书柜</span></h1>
   <div className="shelf-actions">
   <form className="search" role="search" onSubmit={event=>{
    event.preventDefault()
    if(search&&matches.length)choose(matches[0].book.id,event.currentTarget.querySelector('input')??undefined)
   }}>
    <span className="search-icon" aria-hidden="true"/>
    <input type="search" placeholder="搜索书名" aria-label="搜索作品或分季" value={query}
     onChange={event=>updateQuery(event.target.value)} onKeyDown={event=>{
      if(event.key==='Escape'&&query){event.preventDefault();updateQuery('')}
     }}/>
    {search&&<output className="search-status" aria-live="polite">{resultCount?resultCount+' 本':'未找到'}</output>}
   </form>
   <details className="theme-tools">
    <summary aria-label={'书架样式，当前'+shelfThemes[themeId].name}><span className="theme-dot" aria-hidden="true" style={{background:shelfThemes[themeId].swatch}}/>样式</summary>
    <div className="theme-panel" role="group" aria-label="切换书架样式">
     {shelfThemeIds.map(id=><button key={id} type="button" aria-pressed={themeId===id} onClick={event=>{
      setThemeId(id)
      saveShelfTheme(id)
      const details=event.currentTarget.closest('details')!
      details.open=false
      details.querySelector('summary')?.focus()
     }}>
      <span className="theme-swatch" aria-hidden="true" style={{background:shelfThemes[id].swatch}}/>
      <span>{shelfThemes[id].name}<small>{shelfThemes[id].audience}</small></span>
      {id===themeId&&<span aria-hidden="true">✓</span>}
     </button>)}
    </div>
   </details>
   <details className="bookmark-tools">
    <summary>书签</summary>
    <div className="bookmark-panel">
     <button type="button" onClick={exportMarks}>导出书签</button>
     <label>导入书签<input type="file" accept=".json,application/json" onChange={async event=>{
      const input=event.currentTarget
      const file=input.files?.[0]
      if(!file)return
      try{
       const count=importMarks(await file.text(),workIds)
       setBookmarkNotice(count?'已导入 '+count+' 条书签。':'已有这些作品的书签。')
      }catch{setBookmarkNotice('无法导入，请选择从 Panelhouse 导出的书签文件。')}
      input.value=''
     }}/></label>
     <p role="status">{bookmarkNotice}</p>
    </div>
   </details>
   </div>
  </header>
  <section className="scene" aria-label="藏书柜">
   <div className="canvas" ref={host} tabIndex={-1} aria-hidden={fallback}/>
   <nav className={fallback?'flat-shelf':'keyboard-catalog'} aria-label="按书名取书" data-searching={Boolean(search)}>
    {matches.map(({book,title})=><button key={book.id} onClick={event=>choose(book.id,event.currentTarget)}>
     {fallback&&<img src={book.cover} alt="" data-finished-cover={book.finishedCover||undefined}/>}<span>{title}</span>
    </button>)}
    {!matches.length&&<p>没有找到匹配的作品。</p>}
   </nav>
   {(loading||notice)&&<p className="shelf-message" role="status">{loading?'正在取书…':notice}</p>}
   {!entries.length&&<p className="empty-shelf">书架暂无作品。</p>}
   {cabinets.length>1&&<nav className="cabinet-pages" aria-label="切换书柜">
    <button aria-label="上一个书柜" disabled={cabinet===0} onClick={()=>switchCabinet(cabinet-1)}>‹</button>
    <span aria-live="polite">{cabinet+1} / {cabinets.length}</span>
    <button aria-label="下一个书柜" disabled={cabinet+1===cabinets.length} onClick={()=>switchCabinet(cabinet+1)}>›</button>
   </nav>}
  </section>
 </main>
 {reading&&<BookReader key={reading.entry.book.id} edition={reading.edition}
  workId={reading.entry.work.id} readingTitle={reading.entry.work.title} chapters={reading.chapters} volumes={reading.entry.work.volumes} themeId={themeId} direct={reading.direct}
  initial={reading.initial} startChapter={reading.entry.volume?.start}
  onMark={position=>mark(reading.entry.work.id,position)} onClose={finish}/> }
 </>
}
const root=createRoot(document.getElementById('root')!)
root.render(<p className="startup-message" role="status">正在加载书架…</p>)
loadLibrary().then(
 works=>root.render(<App works={works}/>),
 ()=>root.render(<p className="startup-message" role="alert">书库加载失败。请确认本地书柜已启动，再刷新页面。</p>)
)
