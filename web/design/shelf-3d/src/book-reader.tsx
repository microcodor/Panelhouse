import {useEffect,useLayoutEffect,useRef,useState,type CSSProperties,type PointerEvent as ReactPointerEvent} from 'react'
import './book-reader.css'
import type { Edition } from './edition'
import type { TextPage } from './novel-pages'
import type { BookPose } from './shelf'
import type { Volume } from './library'
import type { ShelfThemeId } from './shelf-themes'
import {pageBookmarks,savePageBookmarks} from './bookmarks'
import {ReaderTools,readReaderPreferences,saveReaderPreferences,type ReaderPanel,type ReaderPreferences} from './reader-tools'

export type Chapter={code:string;title:string;pages:(string|TextPage)[]}
export type Mark={chapter:string;page:number}
type Location={chapter:number;page:number}
type Turn={direction:1|-1;target:Location}
type Gesture={pointer:number;start:number;last:number;at:number;velocity:number;direction:1|-1;size:number}
const narrowQuery='(max-width:720px)'
function reduceMotion(){return matchMedia('(prefers-reduced-motion: reduce)').matches}
const clamp=(value:number,min=0,max=1)=>Math.max(min,Math.min(max,value))

type Phase='taking'|'preview'|'opening'|'reading'|'closing'|'returning'
function bounds(element:HTMLElement,yaw=0):BookPose{
 const {x,y,width,height}=element.getBoundingClientRect()
 return {x:x+width/2,y:y+height/2,width,height,yaw}
}
function styleFor(pose:BookPose):Keyframe{
 return {left:pose.x-pose.width/2+'px',top:pose.y-pose.height/2+'px',
  width:pose.width+'px',height:pose.height+'px',transform:'perspective(1100px) rotateY('+pose.yaw+'deg)'}
}

export function BookReader({edition,workId,readingTitle,chapters,volumes,themeId,initial,startChapter,direct,onMark,onClose}:{
 edition:Edition;workId:string;readingTitle:string;chapters:Chapter[];volumes:Volume[];themeId:ShelfThemeId;initial?:Mark;startChapter?:string;direct?:boolean;onMark:(mark:Mark)=>void;onClose:()=>void
}){
 const dialog=useRef<HTMLDialogElement>(null)
 const rig=useRef<HTMLDivElement>(null)
 const cover=useRef<HTMLDivElement>(null)
 const previewAnchor=useRef<HTMLDivElement>(null)
 const readingAnchor=useRef<HTMLDivElement>(null)
 const motion=useRef<Animation|null>(null)
 const coverMotion=useRef<Animation|null>(null)
 const previewAction=useRef<HTMLButtonElement>(null)
 const closeAction=useRef<HTMLButtonElement>(null)
 const [phase,setPhase]=useState<Phase>(direct?'reading':'taking')
 const leaf=useRef<HTMLDivElement>(null)
 const frame=useRef(0)
 const gesture=useRef<Gesture|null>(null)
 const active=useRef<Turn|null>(null)
 const position=useRef(0)
 const callback=useRef(onMark)
 callback.current=onMark
 const [narrow,setNarrow]=useState(()=>matchMedia(narrowQuery).matches)
 const [prefs,setPrefs]=useState(readReaderPreferences)
 const [panel,setPanel]=useState<ReaderPanel|null>(null)
 const [pins,setPins]=useState(()=>pageBookmarks(workId).filter(mark=>
  chapters.some(row=>row.code===mark.chapter&&mark.page<row.pages.length)))
 const unit=edition.novel?'章':'集'
 const mobile=prefs.layout==='auto'?narrow:prefs.layout==='single'
 const remembered=chapters.some(row=>row.code===initial?.chapter)?initial:undefined
 const [location,setLocation]=useState<Location>(()=>({
  chapter:Math.max(0,chapters.findIndex(row=>row.code===(remembered?.chapter??startChapter))),page:remembered?.page??0
 }))
 const {chapter,page}=location
 const opened=phase==='reading'
 const hasPages=phase==='opening'||opened||phase==='closing'
 const [turn,setTurn]=useState<Turn|null>(null)
 const [problem,setProblem]=useState(false)
 const current=chapters[chapter]
 const step=mobile?1:2
 const pageCount=current.pages.length
 const spreadOf=(page:number)=>Math.floor(page/step)*step
 const activePage=Math.min(page,pageCount-1)
 const spread=spreadOf(activePage)
 const pin=pins.find(mark=>mark.chapter===current.code&&mark.page===activePage)??pins.find(mark=>
  mark.chapter===current.code&&mark.page>=spread&&mark.page<spread+step)
 const firstChapter=chapter===0,lastChapter=chapter===chapters.length-1
 const atEnd=spread+step>=pageCount
 const canTurnForward=!atEnd||!lastChapter
 const canTurnBackward=spread>0||!firstChapter

 function previewPose(){return bounds(previewAnchor.current!,-7)}
 function readPose(){return bounds(readingAnchor.current!)}
 function moveBook(poses:BookPose[],duration:number){
  const element=rig.current!
  motion.current?.cancel()
  const keys=poses.map(styleFor)
  Object.assign(element.style,keys[keys.length-1])
  if(reduceMotion())return Promise.resolve()
  motion.current=element.animate(keys,{duration,easing:'cubic-bezier(.22,.64,.25,1)'})
  return motion.current.finished
 }
 function hinge(from:number,to:number,duration:number){
  const element=cover.current!
  coverMotion.current?.cancel()
  element.style.transform='rotateY('+to+'deg)'
  if(reduceMotion())return Promise.resolve()
  coverMotion.current=element.animate(
   [{transform:'rotateY('+from+'deg)'},{transform:'rotateY('+to+'deg)'}],
   {duration,easing:'cubic-bezier(.26,.61,.24,1)'})
  return coverMotion.current.finished
 }
 useLayoutEffect(()=>{
  const element=dialog.current!
  document.documentElement.classList.add('book-in-hand')
  element.showModal()
  element.querySelector<HTMLElement>('.bookroom-focus')?.focus()
  if(!direct){
   const origin=edition.from
   const middle={...origin,x:origin.x+(previewPose().x-origin.x)*.13,
    y:origin.y-18,width:origin.width*1.18,height:origin.height*1.18,yaw:origin.yaw*.82}
   moveBook([origin,middle,previewPose()],670).then(()=>setPhase('preview'),()=>{})
  }
  const mq=matchMedia(narrowQuery)
  const resize=()=>{
   resetTurn()
   setNarrow(mq.matches)
  }
  mq.addEventListener('change',resize)
  return ()=>{
   cancelAnimationFrame(frame.current)
   motion.current?.cancel()
   coverMotion.current?.cancel()
   mq.removeEventListener('change',resize)
   document.documentElement.classList.remove('book-in-hand')
  }
 },[])
 useLayoutEffect(()=>{
  function align(){
   if(phase==='preview'||phase==='reading'){
    Object.assign(rig.current!.style,styleFor(phase==='preview'?previewPose():readPose()))
   }
  }
  align()
  if(phase==='preview')previewAction.current?.focus({preventScroll:true})
  if(phase==='reading')closeAction.current?.focus({preventScroll:true})
  window.addEventListener('resize',align)
  return ()=>window.removeEventListener('resize',align)
 },[phase,mobile])
 useEffect(()=>{
  if(opened)callback.current({chapter:current.code,page:activePage})
 },[current.code,opened,activePage])
 useEffect(()=>{
  const urls=current.pages.slice(Math.max(0,spread-2),spread+4)
  const ahead=atEnd?chapters[chapter+1]?.pages.slice(0,2)??[]:[]
  const behind=spread===0?chapters[chapter-1]?.pages.slice(-2)??[]:[]
  for(const src of [...urls,...ahead,...behind]){
   if(typeof src!=='string')continue
   const img=new Image()
   img.src=src
  }
 },[chapter,spread,atEnd])

 function openBook(){
  if(phase!=='preview')return
  setPhase('opening')
  Promise.all([moveBook([previewPose(),readPose()],630),hinge(0,-180,630)])
   .then(()=>setPhase('reading'),()=>{})
 }
 async function putBack(){
  if(phase!=='preview'&&phase!=='reading')return
  resetTurn()
  setPanel(null)
  const from=previewPose()
  try{
   if(opened){
    setPhase('closing')
    await Promise.all([moveBook([readPose(),from],570),hinge(-180,0,570)])
   }
   setPhase('returning')
   const home=edition.home()
   const approach={...home,x:home.x+(from.x-home.x)*.13,y:home.y-18,
    width:home.width*1.18,height:home.height*1.18,yaw:home.yaw*.82}
   await moveBook([from,approach,home],690)
   onClose()
  }catch{/* The animations are canceled when the reader is disposed. */}
 }
 function draw(progress:number){
  position.current=progress
  const element=leaf.current
  const task=active.current
  if(!element||!task)return
  const sweep=Math.acos(1-2*progress)
  const lift=Math.sin(sweep)
  const width=element.offsetWidth,height=element.offsetHeight
  const curl=width*.037*lift
  // Both faces carry the same outline, mirrored on the back of the paper.
  const outline=(side:1|-1)=>{
   const root=side===1?0:width,edge=width-root
   return `path("M ${root} 0 Q ${root+side*width*.65} 0 ${edge} ${curl} L ${edge} ${height-curl*.5} Q ${root+side*width*.68} ${height} ${root} ${height} Z")`
  }
  element.style.transform='rotateY('+(-task.direction*sweep)+'rad)'
  element.style.setProperty('--paper-lift',String(lift))
  element.style.setProperty('--leaf-outline',outline(task.direction))
  element.style.setProperty('--reverse-outline',outline(task.direction===1?-1:1))
 }
 function start(direction:1|-1){
  if(!opened||active.current)return null
  const page=spread+direction*step
  let target:Location
  if(page>=0&&page<pageCount){
   target={chapter,page}
  }else{
   const adjacent=chapters[chapter+direction]
   if(!adjacent)return null
   target={chapter:chapter+direction,page:direction===1?0:spreadOf(adjacent.pages.length-1)}
  }
  const next={direction,target}
  position.current=0
  active.current=next
  setTurn(next)
  return next
 }
 function settle(complete:boolean){
  const task=active.current
  if(!task)return
  cancelAnimationFrame(frame.current)
  const begin=performance.now(),from=position.current,to=complete?1:0
  const angle=Math.acos(1-2*from)
  const destination=to*Math.PI
  const duration=reduceMotion()?0:Math.max(150,460*Math.abs(destination-angle)/Math.PI)
  const tick=(now:number)=>{
   const t=duration===0?1:clamp((now-begin)/duration)
   const eased=t*t*(3-2*t)
   draw((1-Math.cos(angle+(destination-angle)*eased))/2)
   if(t<1){frame.current=requestAnimationFrame(tick);return}
   if(complete){
    if(task.target.chapter!==chapter)setProblem(false)
    setLocation(task.target)
   }
   active.current=null;gesture.current=null;setTurn(null);position.current=0
  }
  frame.current=requestAnimationFrame(tick)
 }
 function resetTurn(){
  cancelAnimationFrame(frame.current)
  active.current=null;gesture.current=null;setTurn(null);position.current=0
 }
 function jump(next:number,page=0){
  resetTurn()
  setLocation({chapter:next,page})
  setProblem(false)
 }
 function updatePrefs(next:ReaderPreferences){
  if(next.layout!==prefs.layout)resetTurn()
  setPrefs(next)
  saveReaderPreferences(next)
 }
 function togglePin(){
  const next=pin?pins.filter(mark=>mark!==pin):[...pins,{chapter:current.code,page:activePage}]
  setPins(next)
  savePageBookmarks(workId,next)
 }
 function escapeReader(){
  if(panel){
   dialog.current?.querySelector<HTMLButtonElement>('.reader-tool[aria-expanded=true]')?.focus()
   setPanel(null)
  }else void putBack()
 }
 function turnPage(direction:1|-1){
  if(start(direction))settle(true)
 }
 useEffect(()=>{
  const handler=(event:KeyboardEvent)=>{
   if(event.key==='Escape'){event.preventDefault();escapeReader();return}
   if(!opened||(event.target as HTMLElement|null)?.closest('input, select, textarea'))return
   if(event.key==='ArrowRight'||event.key==='ArrowLeft'){
    event.preventDefault();turnPage(event.key==='ArrowRight'?1:-1)
   }
  }
  window.addEventListener('keydown',handler)
  return ()=>window.removeEventListener('keydown',handler)
 })
 function press(event:ReactPointerEvent<HTMLDivElement>){
  if(!opened||event.button!==0||active.current)return
  const rect=event.currentTarget.getBoundingClientRect()
  const px=event.clientX-rect.left
  const direction=px<rect.width*.32?-1:px>rect.width*.68?1:null
  if(!direction)return
  const next=start(direction)
  if(!next)return
  event.currentTarget.setPointerCapture(event.pointerId)
  gesture.current={pointer:event.pointerId,start:event.clientX,last:event.clientX,at:performance.now(),velocity:0,direction:next.direction,size:rect.width/(mobile?1:2)}
 }
 function move(event:ReactPointerEvent<HTMLDivElement>){
  const g=gesture.current
  if(!g||g.pointer!==event.pointerId)return
  const now=performance.now()
  if(now>g.at)g.velocity=(event.clientX-g.last)/(now-g.at)
  g.at=now;g.last=event.clientX
  draw(clamp((g.start-event.clientX)*g.direction/(2*g.size)))
 }
 function release(event:ReactPointerEvent<HTMLDivElement>,cancel=false){
  const g=gesture.current
  if(!g||g.pointer!==event.pointerId)return
  const moved=Math.abs(event.clientX-g.start)
  const recent=performance.now()-g.at<85
  const projected=position.current+(recent?-g.velocity*g.direction*.09:0)
  settle(!cancel&&(moved<8||position.current>.20||projected>.29))
  gesture.current=null
 }
 const target=turn?.target
 const frontPage=spread+(turn?.direction===1&&!mobile?1:0)
 const nextChapter=target?chapters[target.chapter]:current
 const nextPage=target?.page??spread
 const backPage=nextPage+(turn?.direction===-1&&!mobile?1:0)
 const lightStyle={'--lamp-page':.64+prefs.light*.00515,'--lamp-room':.62+prefs.light*.00515} as CSSProperties
 function paper(source:Chapter,index:number){
  const content=source.pages[index]
  if(typeof content==='string')return <img src={content} alt={source.title+' 第 '+(index+1)+' 页'} draggable={false} onError={()=>setProblem(true)}/>
  if(!content)return <div className="endpaper" aria-label="衬页">{!edition.novel&&<span>册</span>}</div>
  return <section className="novel-paper" aria-label={source.title+' 第 '+(index+1)+' 页'}>
   <header>{source.title}</header>
   <div className="novel-lines">{content.lines.map((line,i)=><div className={line.paragraphEnd?undefined:'full-line'} key={i}>{line.text}</div>)}</div>
   <small>{index+1}</small>
  </section>
 }
 useLayoutEffect(()=>{if(turn)draw(position.current)},[turn])
 return <dialog ref={dialog} className="bookroom" data-novel-font={edition.novel?prefs.novelFont:undefined} data-shelf-theme={themeId} data-layout={mobile?'single':'spread'} data-phase={phase} style={lightStyle} aria-label={edition.title+' 阅读室'} onCancel={event=>{event.preventDefault();escapeReader()}}>
  <div className="bookroom-focus" tabIndex={-1}/>
  <div className="reading-shade" aria-hidden="true"/>
  <div className="preview-anchor" ref={previewAnchor} aria-hidden="true"/>
  <div className="reading-anchor" ref={readingAnchor} aria-hidden="true"/>
  <section className="book-preview" inert={phase!=='preview'} aria-label="封面预览">
   <small>{edition.label} · {edition.count}</small>
   <h2>{edition.title}</h2>
   {edition.author&&<p className="edition-cast">{edition.author}</p>}
   <p>{edition.description}</p>
   <div className="preview-actions">
    <button ref={previewAction} className="read-book" onClick={openBook}>{remembered?'继续阅读':'翻开阅读'}</button>
    {edition.novel?.epub&&<a className="reader-glass" href={edition.novel.epub} download>下载 EPUB</a>}
    <button className="reader-glass" onClick={()=>void putBack()}>放回书架</button>
   </div>
   {remembered&&<small className="bookmark-label">上次读到 · 第 {remembered.chapter} {unit}，第 {remembered.page+1} 页</small>}
  </section>
  <header className="bookroom-header reader-controls" inert={!opened}>
   <button ref={closeAction} className="reader-glass" onClick={()=>void putBack()}>‹ 合上放回</button>
   <div className="bookroom-title"><strong>{readingTitle}</strong><small>{current.code} · {current.title}</small></div>
   <ReaderTools panel={panel} onPanel={setPanel} chapters={chapters} volumes={volumes} chapter={chapter}
    unit={unit} prefs={prefs} onPrefs={updatePrefs} pins={pins} pinned={Boolean(pin)} onPin={togglePin} onJump={jump}/>
  </header>
  <div className="book-rig" ref={rig} style={{'--book-color':edition.color} as CSSProperties}>
   <div className="closed-block" aria-hidden="true"/>
   {hasPages&&<div className="page-stage">
    <div className={'paper-book'+(turn?' turning':'')} inert={!opened} onPointerDown={press} onPointerMove={move} onPointerUp={release} onPointerCancel={e=>release(e,true)} onLostPointerCapture={e=>release(e,true)}>
     <div className="binding" aria-hidden="true"></div>
     <div className="page-block block-left" aria-hidden="true"></div><div className="page-block block-right" aria-hidden="true"></div>
     {mobile?<div className="sheet one">{paper(nextChapter,nextPage)}</div>:<>
      <div className="sheet left">{turn?.direction===-1?paper(nextChapter,nextPage):paper(current,spread)}</div>
      <div className="sheet right">{turn?.direction===1?paper(nextChapter,nextPage+1):paper(current,spread+1)}</div>
      <div className="gutter" aria-hidden="true"></div>
     </>}
     {pin&&!turn&&<span className={'page-ribbon'+(!mobile&&pin.page===spread?' left':'')} aria-hidden="true"/>}
     {turn&&<div ref={leaf} className={'leaf '+(turn.direction===1?'forward':'backward')} aria-hidden="true">
      <div className="leaf-face front">{paper(current,frontPage)}</div>
      <div className="leaf-face reverse">{paper(nextChapter,backPage)}</div>
     </div>}
    </div>
   </div>}
   <div className="book-cover" ref={cover} aria-hidden="true">
    <div className="cover-art"><img src={edition.cover} alt="" draggable={false}/></div>
    <div className="cover-liner">
     {!mobile&&hasPages&&paper(current,spread)}
    </div>
   </div>
  </div>
  <footer className="bookroom-footer reader-controls" inert={!opened}>
   <button className="reader-glass" disabled={!canTurnBackward} onClick={()=>turnPage(-1)}>‹ {spread===0?'上一'+unit:'上一页'}</button>
   <div className="reader-location" aria-live="polite">{(step===1||spread+1===pageCount?String(spread+1):(spread+1)+'–'+(spread+2))+' / '+pageCount}
    <small>{problem?'有书页未能加载':atEnd?(lastChapter?'已到作品末页':'继续翻页进入下一'+unit):'拖动页边或使用方向键'}</small>
   </div>
   <button className="reader-glass" disabled={!canTurnForward} onClick={()=>turnPage(1)}>{atEnd?'下一'+unit:'下一页'} ›</button>
  </footer>
 </dialog>
}
