// Cabinet drawings use millimeters, measured from the top-left of the front face.
export const cabinet = {width:1500,height:1000,depth:300,thickness:24}
type Board = [x:number,y:number,width:number,height:number]
type Bay = {left:number;right:number;top:number;floor:number}
export type ShelfTheme = {
 name:string; audience:string; swatch:string; slab:string; back:string; grain?:string;
 radius?:number; edgeInk?:string; accent?:{x:number;top:number;bottom:number;color:string};
 boards:Board[]; bays:Bay[];
 sky:string; ground:string; fill:number; light:string; key:number; exposure:number;
}

const bay=(left:number,right:number,top:number,floor:number):Bay=>({left,right,top,floor})

export const shelfThemes = {
 designer:{
  name:'设计师书架',audience:'浅梣木 · 雾蓝',swatch:'#c9aa86',
  slab:'#d6ae84',back:'#ead0b1',grain:'#69432b',
  accent:{x:1072,top:352,bottom:650,color:'#74899f'},
  boards:[[24,328,1452,24],[24,650,1452,24],[856,24,24,304],[548,352,24,298],[1048,352,24,298],[766,674,24,302]],
  bays:[bay(572,1048,352,650),bay(24,856,24,328),bay(880,1476,24,328),bay(24,548,352,650),
   bay(1072,1476,352,650),bay(24,766,674,976),bay(790,1476,674,976)],
  sky:'#fff9ef',ground:'#a48b72',fill:1.22,light:'#fff3df',key:2,exposure:1.02,
 },
 engineer:{
  name:'工程师书架',audience:'烟灰玻璃 · 圆角',swatch:'#566171',
  slab:'#7b8895',back:'#424a55',radius:48,
  boards:[[738,24,24,952],[24,326,714,24],[762,326,714,24],[24,611,714,24],[762,611,714,24],[1112,635,24,341]],
  bays:[bay(762,1476,24,326),bay(24,738,24,326),bay(24,738,350,611),bay(762,1476,350,611),bay(24,738,635,976),bay(762,1112,635,976),bay(1136,1476,635,976)],
  sky:'#d9e7fb',ground:'#526176',fill:1.2,light:'#edf4ff',key:2.03,exposure:1.04,
 },
 teacher:{
  name:'教师书架',audience:'哑光白 · 鼠尾草绿',swatch:'#a9ae96',
  slab:'#e7e1d4',back:'#a4a88e',
  boards:[[24,232,1452,24],[24,442,1452,24],[24,648,1452,24],[738,672,24,304]],
  bays:[bay(24,738,672,976),bay(24,1476,24,232),bay(24,1476,256,442),bay(24,1476,466,648),bay(762,1476,672,976)],
  sky:'#fbfcf1',ground:'#a2a18d',fill:1.22,light:'#fff8e8',key:1.8,exposure:1.02,
 },
 editor:{
  name:'编辑书架',audience:'烟熏胡桃木 · 亚麻',swatch:'#805941',
  slab:'#754a30',back:'#a18c75',grain:'#382013',
  boards:[[24,375,1452,24],[992,24,24,351],[24,635,1452,24],[738,659,24,317],[762,796,714,24]],
  bays:[bay(24,992,24,375),bay(1016,1476,24,375),bay(24,1476,399,635),bay(24,738,659,976),bay(762,1476,820,976),bay(762,1476,659,796)],
  sky:'#fff4e8',ground:'#806751',fill:1.32,light:'#fff1dd',key:2.08,exposure:1.06,
 },
 maple:{
  name:'浅木书柜',audience:'直纹枫木 · 八格',swatch:'#e7cda4',
  slab:'#efd4ac',back:'#efd9b6',grain:'#8d6842',edgeInk:'#59422c',
  boards:[[24,328,1452,24],[24,650,1452,24],
   [492,24,24,304],[984,24,24,304],[492,352,24,298],[984,352,24,298],[738,674,24,302]],
  bays:[bay(516,984,352,650),bay(24,492,24,328),bay(516,984,24,328),bay(1008,1476,24,328),
   bay(24,492,352,650),bay(1008,1476,352,650),bay(24,738,674,976),bay(762,1476,674,976)],
  sky:'#fffaf0',ground:'#cbb59a',fill:1.46,light:'#fff8ec',key:1.55,exposure:1.02,
 },
} satisfies Record<string,ShelfTheme>

export type ShelfThemeId=keyof typeof shelfThemes
export const shelfThemeIds=Object.keys(shelfThemes) as ShelfThemeId[]
export const defaultShelfTheme:ShelfThemeId='designer'
const storageKey='panelhouse-shelf-style-v1'
const priorThemes:Record<string,ShelfThemeId>={podium:'teacher',glass:'engineer',night:'engineer'}

export function savedShelfTheme():ShelfThemeId{
 try{
  const saved=localStorage.getItem(storageKey)
  if(saved&&Object.hasOwn(shelfThemes,saved))return saved as ShelfThemeId
  if(saved&&Object.hasOwn(priorThemes,saved))return priorThemes[saved]
 }catch{}
 return defaultShelfTheme
}

export function saveShelfTheme(id:ShelfThemeId){
 try{localStorage.setItem(storageKey,id)}catch{}
}
