import type {Mark} from './book-reader'

const key='coupletoon-book-progress-v1'
const pinsKey='panelhouse-page-bookmarks-v1'
type Marks=Record<string,Mark>

function validMark(mark:Mark|undefined){
 return mark&&typeof mark.chapter==='string'&&/^[BH]?[0-9]{3,}$/.test(mark.chapter)&&
  Number.isSafeInteger(mark.page)&&mark.page>=0
}

function validWorks(value:unknown){
 if(!value||typeof value!=='object'||Array.isArray(value))return []
 return Object.entries(value).filter(([id])=>/^[\p{L}\p{N}_-]+$/u.test(id))
}

function validMarks(value:unknown):Marks{
 return Object.fromEntries(validWorks(value).filter(([,mark])=>validMark(mark)))
}

function validPins(value:unknown):Record<string,Mark[]>{
 return Object.fromEntries(validWorks(value).filter(([,marks])=>Array.isArray(marks)).map(([id,marks])=>
  [id,marks.filter(validMark)]))
}

function readPins(){
 try{return validPins(JSON.parse(localStorage.getItem(pinsKey)||'{}'))}catch{return {}}
}

export function pageBookmarks(id:string){return readPins()[id]??[]}
export function savePageBookmarks(id:string,marks:Mark[]){
 try{localStorage.setItem(pinsKey,JSON.stringify({...readPins(),[id]:marks}))}catch{}
}
const markKey=({chapter,page}:Mark)=>chapter+'/'+page

export function readMarks():Marks{
 try{return validMarks(JSON.parse(localStorage.getItem(key)||'{}'))}catch{return {}}
}

export function saveMark(id:string,mark:Mark){
 try{localStorage.setItem(key,JSON.stringify({...readMarks(),[id]:mark}))}catch{}
}

export function importMarks(text:string,workIds:Set<string>){
 const file=JSON.parse(text)
 if(file?.format!=='coupletoon-bookmarks'||file.version!==1)throw new Error('书签文件格式不正确')
 const added=Object.fromEntries(Object.entries(validMarks(file.marks)).filter(([id])=>workIds.has(id)))
 const importedPins=Object.entries(validPins(file.pageBookmarks)).filter(([id,marks])=>workIds.has(id)&&marks.length)
 if(!Object.keys(added).length&&!importedPins.length)throw new Error('文件中没有当前书库的有效书签')
 const current=readMarks()
 const missing=Object.fromEntries(Object.entries(added).filter(([id])=>!Object.hasOwn(current,id)))
 localStorage.setItem(key,JSON.stringify({...current,...missing}))
 const pins=readPins()
 let count=Object.keys(missing).length
 for(const [id,marks] of importedPins){
  const merged=new Map((pins[id]??[]).map(mark=>[markKey(mark),mark]))
  const previous=merged.size
  for(const mark of marks)merged.set(markKey(mark),mark)
  pins[id]=[...merged.values()]
  count+=merged.size-previous
 }
 localStorage.setItem(pinsKey,JSON.stringify(pins))
 return count
}

export function exportMarks(){
 const file=new Blob([JSON.stringify({format:'coupletoon-bookmarks',version:1,marks:readMarks(),pageBookmarks:readPins()},null,2)],{type:'application/json'})
 const url=URL.createObjectURL(file)
 const link=document.createElement('a')
 link.href=url
 link.download='Panelhouse-书签.json'
 link.click()
 setTimeout(()=>URL.revokeObjectURL(url),1000)
}
