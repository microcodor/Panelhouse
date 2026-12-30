import type {Chapter,Mark} from './book-reader'
import type {Book} from './shelf'
import {paginateNovel,type NovelChapter} from './novel-pages'

export type Volume = {number:number;title:string;start:string;end:string;count:number;cover:string}
export type Work = {
 id:string;title:string;author:string;kind:string;description:string;cover:string;
 chapterCount:number;chapters?:Chapter[];volumes:Volume[];showVolumes?:boolean;finishedCover?:boolean;
 novel?:{text:string;epub?:string};novelChapters?:NovelChapter[];
}
export type ShelfEntry = {book:Book;work:Work;volume?:Volume;title:string}
export type ReadingLink = {work:string;chapter?:string;page:number}

async function readJson<T>(path:string):Promise<T>{
 const response=await fetch(path,{cache:'no-store'})
 if(!response.ok)throw new Error('无法读取书库')
 return response.json()
}

export async function loadLibrary(){
 const embedded=JSON.parse(document.getElementById('shelf-library')!.textContent!) as {works:Work[]|null}
 if(embedded.works)return embedded.works.map(work=>({...work,chapterCount:work.chapterCount??work.chapters?.length??0}))
 return (await readJson<{works:Work[]}>('./catalog.json')).works
}

export async function loadChapters(work:Work){
 if(work.novel){
  const chapters=work.novelChapters??(await readJson<{chapters:NovelChapter[]}>(work.novel.text)).chapters
  return paginateNovel(chapters)
 }
 return work.chapters??(await readJson<{chapters:Chapter[]}>('./works/'+encodeURIComponent(work.id)+'.json')).chapters
}

export function readingLink():ReadingLink|null{
 const match=location.hash.match(/^#\/read\/([^/]+)(?:\/([BH]?[0-9]{3,})(?:\/([1-9][0-9]*))?)?$/)
 if(!match)return null
 try{
  const page=Number(match[3]??1)-1
  return Number.isSafeInteger(page)?{work:decodeURIComponent(match[1]),chapter:match[2],page}:null
 }catch{return null}
}

export function writeReadingLink(work:string,mark:Mark,replace:boolean){
 const hash='#/read/'+encodeURIComponent(work)+'/'+mark.chapter+'/'+(mark.page+1)
 if(location.hash!==hash)history[replace?'replaceState':'pushState'](null,'',hash)
}

const palette=['#75463a','#46625b','#895c39','#445b69','#765b43','#6e485b','#536945','#744c39']
const topProfiles=[
 {width:1.62,height:2.08,depth:.28,angle:-.13},
 {width:1.49,height:1.96,depth:.24,angle:.12},
 {width:1.34,height:2.02,depth:.26,angle:-.1},
]

export function makeCabinets(works:Work[]){
 const top=works.map((work,index):ShelfEntry=>{
  const slot=index%3
  const profile=topProfiles[slot]
  return {work,title:work.title,book:{
   ...profile,
   ...((work.novel||work.finishedCover)&&{width:profile.height*2/3,finishedCover:true}),
   id:'work:'+work.id,title:work.title,seriesTitle:work.title,cover:work.cover,editionTitle:work.author,
   color:index===0?'#684433':index===1?'#244844':palette[index%palette.length],
  }}
 })
 const lower=works.filter(work=>work.showVolumes!==false).flatMap(work=>work.volumes.map(volume=>({work,volume}))).map(({work,volume},index):ShelfEntry=>{
  const slot=index%8
  const title='第 '+volume.number+' 季'
  return {work,volume,title:work.title+' · '+title,
   book:{id:'volume:'+work.id+':'+volume.number,title,seriesTitle:work.title,cover:volume.cover,editionTitle:volume.title,
    volume:volume.number,color:palette[slot],
    width:.96,height:1.44+(slot%2)*.056,depth:.305+(slot%3)*.045,
    angle:slot===0||slot===7?1.18:1.36+(slot%3)*.035,
   },
  }
 })
 return Array.from({length:Math.max(1,Math.ceil(top.length/3),Math.ceil(lower.length/8))},(_,i)=>[
  ...top.slice(i*3,i*3+3),...lower.slice(i*8,i*8+8),
 ])
}
