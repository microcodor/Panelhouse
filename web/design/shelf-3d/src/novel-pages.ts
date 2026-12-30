import type {Chapter} from './book-reader'

export type NovelChapter={code:string;title:string;paragraphs:string[]}
export type TextPage={lines:{text:string;paragraphEnd:boolean}[]}

// Use the same page breaks in both layouts, so a saved page number survives
// a resize or a switch between single pages and spreads.
const columns=24
const linesPerPage=18
const opening=/[（《〈「『【〔“‘]$/u
const closing=/^[，。！？；：、）》〉」』】〕”’…—,.!?;:]/u

export function paginateNovel(chapters:NovelChapter[]):Chapter[]{
 return chapters.map(({code,title,paragraphs})=>{
  const lines=paragraphs.flatMap(paragraph=>{
   const characters=Array.from('　　'+paragraph)
   const wrapped:TextPage['lines']=[]
   for(let start=0;start<characters.length;){
    let end=Math.min(start+columns,characters.length)
    // Keep opening punctuation off line ends and closing punctuation off starts.
    while(end>start+1&&end<characters.length&&
     (opening.test(characters[end-1])||closing.test(characters[end])))end--
    if(end===start+1)end=Math.min(start+columns,characters.length)
    wrapped.push({text:characters.slice(start,end).join(''),paragraphEnd:end===characters.length})
    start=end
   }
   return wrapped
  })
  const pages:TextPage[]=[]
  for(let i=0;i<lines.length;i+=linesPerPage)pages.push({lines:lines.slice(i,i+linesPerPage)})
  return {code,title,pages}
 })
}
