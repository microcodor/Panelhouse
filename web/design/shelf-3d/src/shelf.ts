import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import {cabinet,defaultShelfTheme,shelfThemes,type ShelfTheme,type ShelfThemeId} from './shelf-themes'

export type Book = { id: string; title: string; cover: string; color: string; width: number; height: number; depth: number; angle: number; editionTitle: string; seriesTitle: string; finishedCover?: boolean; volume?: number }
export type BookPose = { x: number; y: number; width: number; height: number; yaw: number }
type Volume = { book: Book; homeDepth:number; object: THREE.Group; spine: THREE.MeshStandardMaterial; cover: THREE.MeshBasicMaterial; depthSpeed: number }

export function makeShelf(host: HTMLElement, books: Book[], choose: (id: string) => void, themeId:ShelfThemeId=defaultShelfTheme) {
  const theme=shelfThemes[themeId]
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = theme.exposure
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  host.append(renderer.domElement)
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(32, 1, .1, 60)
  const focus = new THREE.Vector3()
  const root = new THREE.Group()
  scene.add(root)
  const mm=.006
  const {width,height,depth,thickness}=cabinet
  const groundLevel=-height*mm/2
  const frontX=(x:number)=>(x-width/2)*mm
  const frontY=(y:number)=>(height/2-y)*mm
  const uprightStarts=theme.boards.filter(board=>board[2]===thickness).map(board=>board[0])
  const resizeCabinet:((widthScale:number)=>void)[]=[]
  let widthScale=1

  function adaptedX(x:number,scale:number){
    if(x<=thickness)return frontX(0)*scale+x*mm
    if(x>=width-thickness)return frontX(width)*scale+(x-width)*mm
    // Move both edges of each upright by the same distance, preserving its thickness.
    const start=uprightStarts.find(left=>x>=left&&x<=left+thickness)
    if(start===undefined)return frontX(x)*scale
    const center=start+thickness/2
    return frontX(center)*scale+(x-center)*mm
  }

  function fitBoard(mesh:THREE.Mesh,x:number,w:number){
    resizeCabinet.push(scale=>{
      const left=adaptedX(x,scale),right=adaptedX(x+w,scale)
      mesh.position.x=(left+right)/2
      mesh.scale.x=(right-left)/(w*mm)
    })
  }
  const daylight = new THREE.DirectionalLight(theme.light,theme.key)
  daylight.position.set(-3.5,6,6.8)
  daylight.castShadow=true
  daylight.shadow.mapSize.set(2048,2048)
  Object.assign(daylight.shadow.camera,{left:-6,right:6,top:5,bottom:-5})
  daylight.shadow.radius=5
  daylight.shadow.intensity=.48
  daylight.shadow.bias=-.00023
  daylight.shadow.normalBias=.018
  const bounce = new THREE.DirectionalLight(theme.sky,.35)
  bounce.position.set(3,2,6)
  const ambient=new THREE.HemisphereLight(theme.sky,theme.ground,theme.fill)
  scene.add(daylight,bounce,ambient)

  function texture(width:number,height:number,paint:(ctx:CanvasRenderingContext2D)=>void){
    const canvas=document.createElement('canvas'); canvas.width=width; canvas.height=height
    paint(canvas.getContext('2d')!)
    const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace
    map.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy())
    return map
  }

  const pageMap=texture(256,384,c=>{
    c.fillStyle='#eadaba';c.fillRect(0,0,256,384)
    for(let i=0;i<256;i+=3){c.fillStyle=i%12?'#4c38291d':'#745f4b62';c.fillRect(i,0,1,384)}
  })
  const paper=new THREE.MeshStandardMaterial({map:pageMap,roughness:.93,color:'#fff5e4'})
  function box(w:number,h:number,d:number,x:number,y:number,z:number,m:THREE.Material|THREE.Material[],parent:THREE.Object3D=root,radius=0) {
    const geometry=radius?new RoundedBoxGeometry(w,h,d,3,radius):new THREE.BoxGeometry(w,h,d)
    const object=new THREE.Mesh(geometry,m)
    parent.add(object);object.position.set(x,y,z);object.castShadow=true;object.receiveShadow=true
    return object
  }

  function grain(base:string,line:string,vertical=false){
    return texture(512,512,ctx=>{
      ctx.fillStyle=base
      ctx.fillRect(0,0,512,512)
      if(vertical){ctx.translate(512,0);ctx.rotate(Math.PI/2)}
      ctx.strokeStyle=line
      for(let i=0;i<340;i++){
        const y=(i*139)%512
        const wave=2+i%11
        ctx.globalAlpha=.017+(i%9)*.007
        ctx.lineWidth=.45+i%5*.32
        ctx.beginPath()
        ctx.moveTo(0,y)
        ctx.bezierCurveTo(205,y-wave,320,y+wave,512,y-wave/2)
        ctx.stroke()
      }
    })
  }

  function makeFrame(){
    const {grain:grainColor,radius,accent,edgeInk}:ShelfTheme=theme
    const glass=radius!==undefined
    const slab=glass
      ?new THREE.MeshPhysicalMaterial({color:theme.slab,roughness:.29,metalness:.32,
        clearcoat:1,clearcoatRoughness:.18,transparent:true,opacity:.89})
      :new THREE.MeshStandardMaterial({color:grainColor?'#fff':theme.slab,
        map:grainColor?grain(theme.slab,grainColor):null,roughness:.64})
    const upright=grainColor?new THREE.MeshStandardMaterial({
      map:grain(theme.slab,grainColor,true),roughness:.64,
    }):slab
    const back=new THREE.MeshStandardMaterial({color:grainColor?'#fff':theme.back,
      map:grainColor?grain(theme.back,grainColor,Boolean(edgeInk)):null,roughness:.94})
    const backDepth=thickness*mm
    const backZ=(-depth+thickness)*mm/2
    const backPanel=box((width-2*thickness)*mm,(height-2*thickness)*mm,backDepth,0,0,backZ,back,root,
      radius?(radius-thickness)*mm:0)
    backPanel.castShadow=false
    fitBoard(backPanel,thickness,width-2*thickness)

    const ink=edgeInk?new THREE.LineBasicMaterial({color:edgeInk,transparent:true,opacity:.48,toneMapped:false}):null
    function panel(x:number,y:number,w:number,h:number){
      const board=box(w*mm,h*mm,depth*mm,frontX(x+w/2),frontY(y+h/2),0,w<h?upright:slab,root,ink?0:.009)
      if(ink)board.add(new THREE.LineSegments(new THREE.EdgesGeometry(board.geometry),ink))
      fitBoard(board,x,w)
    }
    if(glass){
      // One rounded ring with a constant wall thickness surrounds the smoked glass bays.
      const rounded=(path:THREE.Path,inset:number,corner:number,scale:number)=>{
        const left=adaptedX(inset,scale),right=adaptedX(width-inset,scale)
        const top=frontY(inset),bottom=frontY(height-inset),r=corner*mm
        path.moveTo(left+r,bottom)
        path.lineTo(right-r,bottom);path.quadraticCurveTo(right,bottom,right,bottom+r)
        path.lineTo(right,top-r);path.quadraticCurveTo(right,top,right-r,top)
        path.lineTo(left+r,top);path.quadraticCurveTo(left,top,left,top-r)
        path.lineTo(left,bottom+r);path.quadraticCurveTo(left,bottom,left+r,bottom)
      }
      const ringGeometry=(scale:number)=>{
        const outline=new THREE.Shape(),opening=new THREE.Path()
        rounded(outline,0,radius,scale)
        rounded(opening,thickness,radius-thickness,scale)
        outline.holes.push(opening)
        return new THREE.ExtrudeGeometry(outline,{depth:depth*mm,bevelEnabled:false})
      }
      const ring=new THREE.Mesh(ringGeometry(1),slab)
      resizeCabinet.push(scale=>{
        ring.geometry.dispose()
        ring.geometry=ringGeometry(scale)
      })
      ring.position.z=-depth*mm/2
      ring.castShadow=true;ring.receiveShadow=true
      root.add(ring)
    }else{
      panel(0,0,width,thickness)
      panel(0,height-thickness,width,thickness)
      panel(0,thickness,thickness,height-2*thickness)
      panel(width-thickness,thickness,thickness,height-2*thickness)
    }

    if(accent){
      const accentBack=new THREE.MeshStandardMaterial({color:accent.color,roughness:.87})
      const accentWidth=width-thickness-accent.x
      const accentHeight=accent.bottom-accent.top
      const insert=box(accentWidth*mm,accentHeight*mm,.012,
        frontX(accent.x+accentWidth/2),frontY(accent.top+accentHeight/2),backZ+backDepth/2+.006,accentBack)
      insert.castShadow=false
      fitBoard(insert,accent.x,accentWidth)
    }
    theme.boards.forEach(board=>panel(...board))
  }
  makeFrame()
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(26,20),new THREE.ShadowMaterial({opacity:themeId==='engineer'?.24:.17}))
  ground.rotation.x=-Math.PI/2;ground.position.set(0,groundLevel,1);ground.receiveShadow=true;scene.add(ground)

  type CoverTexture={image:HTMLImageElement;map:THREE.CanvasTexture;preview?:string}
  const coverTextures=new Map<string,CoverTexture>()
  let frame=0, previous=0, lifted='', hoverId=''
  let queryHits:Set<string>|null=null
  let shelfLight=1
  let onReady=true
  function coverMap(book:Book){
    const height=1500
    const width=Math.round(height*book.width/book.height)
    const image=new Image()
    const map=texture(width,height,()=>{})
    const asset:CoverTexture={image,map}
    const canvas=map.image as HTMLCanvasElement
    const ctx=canvas.getContext('2d')!
    const titleFont='"Songti SC","STSong",serif'
    ctx.imageSmoothingQuality='high'

    function fittedImage(y:number,areaHeight:number){
      if(!image.naturalWidth)return
      const scale=Math.max(width/image.naturalWidth,areaHeight/image.naturalHeight)
      const w=image.naturalWidth*scale,h=image.naturalHeight*scale
      ctx.save()
      ctx.beginPath();ctx.rect(0,y,width,areaHeight);ctx.clip()
      ctx.drawImage(image,(width-w)/2,y+(areaHeight-h)*.44,w,h)
      ctx.restore()
    }
    function label(text:string,size:number,baseline:number,color:string){
      ctx.textAlign='center'
      ctx.font='bold '+size+'px '+titleFont
      ctx.fillStyle=color
      ctx.fillText(text,width/2,baseline,width*.86)
    }
    function paint(){
      ctx.fillStyle=book.color;ctx.fillRect(0,0,width,height)
      if(book.finishedCover){
        if(image.naturalWidth){
          const scale=Math.min(width/image.naturalWidth,height/image.naturalHeight)
          const w=image.naturalWidth*scale,h=image.naturalHeight*scale
          ctx.drawImage(image,(width-w)/2,(height-h)/2,w,h)
        }
        map.needsUpdate=true
        return
      }
      if(book.volume){
        fittedImage(0,1170)
        const shade=ctx.createLinearGradient(0,920,0,1260)
        shade.addColorStop(0,'transparent');shade.addColorStop(.72,book.color)
        ctx.fillStyle=shade;ctx.fillRect(0,920,width,340)
        label(book.seriesTitle+' · 第 '+book.volume+' 季',45,1223,'#edd3a2')
        label(book.editionTitle,91,1357,'#fff5df')
      }else{
        fittedImage(0,height)
        const shade=ctx.createLinearGradient(0,982,0,height)
        shade.addColorStop(0,'transparent');shade.addColorStop(.64,'#271a15b8');shade.addColorStop(1,'#211512ee')
        ctx.fillStyle=shade;ctx.fillRect(0,982,width,height-982)
        const subtitle=book.editionTitle!==book.title?book.editionTitle:''
        label(book.title,167,subtitle?1300:1345,'#fff6df')
        if(subtitle)label(subtitle,53,1387,'#f5dcad')
      }
      ctx.lineWidth=2
      ctx.strokeStyle='#f5d6a36b'
      ctx.strokeRect(26,26,width-52,height-52)
      map.needsUpdate=true
    }
    paint()
    image.onload=()=>{
      if(!onReady)return
      paint();request()
      canvas.toBlob(blob=>{
        if(blob&&onReady)asset.preview=URL.createObjectURL(blob)
      },'image/webp',.96)
    }
    image.src=book.cover
    coverTextures.set(book.id,asset)
    return map
  }

  const volumes:Volume[]=books.map((original,index)=>{
    const {bays}=theme
    const bayIndex=index%bays.length
    const bay=bays[bayIndex]
    const stacks=Math.ceil((books.length-bayIndex)/bays.length)
    const slotWidth=(bay.right-bay.left)*mm/stacks
    const visibleWidth=Math.abs(original.width*Math.cos(original.angle))+Math.abs(original.depth*Math.sin(original.angle))
    const scale=Math.min(267*mm/original.height,(bay.floor-bay.top-32)*mm/original.height,(slotWidth-.12)/visibleWidth)
    const book={...original,width:original.width*scale,height:original.height*scale,depth:original.depth*scale}
    const object=new THREE.Group()
    const homeDepth=depth*mm/2-.28
    const slot=(Math.floor(index/bays.length)+.5)/stacks
    const bookX=(scale:number)=>THREE.MathUtils.lerp(adaptedX(bay.left,scale),adaptedX(bay.right,scale),slot)
    resizeCabinet.push(scale=>{object.position.x=bookX(scale)})
    scene.add(object);object.position.set(bookX(1),frontY(bay.floor)+book.height/2,homeDepth)
    object.rotation.y=book.angle
    const edge=new THREE.MeshStandardMaterial({color:book.color,roughness:.63})
    const cover=new THREE.MeshBasicMaterial({map:coverMap(book),toneMapped:false})
    box(book.width-.052,book.height-.059,book.depth-.052,0,0,0,[paper,edge,paper,paper,edge,edge],object,.016)
    box(book.width,book.height,.031,0,0,book.depth*.5,[edge,edge,edge,edge,cover,edge],object,.01)
    box(book.width,book.height,.031,0,0,-book.depth*.5,edge,object,.012)
    const spineMap=texture(256,1024,ctx=>{
      const fold=ctx.createLinearGradient(0,0,256,0)
      fold.addColorStop(0,'#0c120c64');fold.addColorStop(.17,'#ffffff10')
      fold.addColorStop(.63,'#ffffff00');fold.addColorStop(1,'#130f0c68')
      ctx.fillStyle=book.color;ctx.fillRect(0,0,256,1024)
      ctx.fillStyle=fold;ctx.fillRect(0,0,256,1024)
      for(let i=0;i<430;i++){
        ctx.fillStyle=i%2?'#fff7dc10':'#0d0b0a13'
        ctx.fillRect((i*79)%256,(i*521)%1024,2,(i%5)+1)
      }
      ctx.strokeStyle='#e5c797ad';ctx.lineWidth=3;ctx.strokeRect(22,55,212,914)
      ctx.fillStyle='#e0c0868f'
      for(const y of [83,98,875,890])ctx.fillRect(22,y,212,3)
      ctx.fillStyle='#fff0ce';ctx.textAlign='center'
      ctx.font='bold 70px "Songti SC","STSong",serif'
      const t=book.volume?book.editionTitle:book.title
      const characters=Array.from(t.replace(/[^\p{L}\p{N}]/gu,''))
      characters.forEach((char,i)=>ctx.fillText(char,128,414+(i-(characters.length-1)/2)*90))
      if(book.volume){
        ctx.font='72px Georgia,serif'
        ctx.fillText(String(book.volume).padStart(2,'0'),128,798)
      }
    })
    const spine=new THREE.MeshStandardMaterial({map:spineMap,roughness:.53})
    box(.051,book.height,book.depth+.035,-book.width*.5,0,0,[edge,spine,edge,edge,edge,edge],object,.012)
    object.userData.id=book.id
    return {book,homeDepth,object,spine,cover,depthSpeed:0}
  })
  const projected=new THREE.Vector3()
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  let pressed: {id:string; x:number; y:number}|null=null
  function resize(){
    const w=host.clientWidth,h=host.clientHeight
    if(!w||!h)return
    renderer.setSize(w,h,false)
    camera.aspect=w/h
    const nextScale=THREE.MathUtils.clamp(camera.aspect/1.49,1,2.55)
    if(Math.abs(nextScale-widthScale)>.001){
      widthScale=nextScale
      resizeCabinet.forEach(update=>update(widthScale))
      daylight.shadow.camera.left=-6*widthScale
      daylight.shadow.camera.right=6*widthScale
      daylight.shadow.camera.updateProjectionMatrix()
      ground.scale.x=widthScale
    }
    const halfWidth=width*mm*widthScale/2
    const corners=[-halfWidth,halfWidth].flatMap(x=>
      [groundLevel,-groundLevel].flatMap(y=>
        [-depth*mm/2,depth*mm/2].map(z=>new THREE.Vector3(x,y,z))))
    camera.updateProjectionMatrix()
    const sideGutter=Math.min(24,Math.max(9,w*.014))
    const horizontalLimit=1-2*sideGutter/w
    const verticalLimit=1-12/h
    function fits(distance:number){
      camera.position.set(0,focus.y+.37,distance)
      camera.lookAt(focus)
      camera.updateMatrixWorld()
      return corners.every(corner=>{
        projected.copy(corner).project(camera)
        return Math.abs(projected.x)<horizontalLimit&&Math.abs(projected.y)<verticalLimit
      })
    }
    let near=4,far=Math.max(15,18/camera.aspect)
    for(let i=0;i<18;i++){
      const middle=(near+far)/2
      if(fits(middle))far=middle
      else near=middle
    }
    fits(far)
    request()
  }
  const sizeObserver=new ResizeObserver(resize);sizeObserver.observe(host)
  const ray=new THREE.Raycaster(), pointer=new THREE.Vector2()
  function hit(event:PointerEvent){
    const rect=renderer.domElement.getBoundingClientRect()
    pointer.set((event.clientX-rect.x)/rect.width*2-1,1-(event.clientY-rect.y)/rect.height*2)
    ray.setFromCamera(pointer,camera)
    const h=ray.intersectObjects(volumes.filter(v=>v.object.visible).map(v=>v.object),true)[0]
    if(!h)return ''
    let node:THREE.Object3D|null=h.object
    while(node&&!node.userData.id)node=node.parent
    return String(node?.userData.id||'')
  }
  const canvas=renderer.domElement
  canvas.style.touchAction='pan-y'
  function pointerMove(event:PointerEvent){
    const id=hit(event)
    if(id!==hoverId){hoverId=id;canvas.style.cursor=id?'pointer':'';request()}
  }
  function press(event:PointerEvent){
    if(event.button!==0)return
    const id=hit(event)
    if(id)pressed={id,x:event.clientX,y:event.clientY}
  }
  function release(event:PointerEvent){
    const start=pressed
    pressed=null
    if(start&&Math.hypot(event.clientX-start.x,event.clientY-start.y)<10&&hit(event)===start.id)choose(start.id)
  }
  canvas.addEventListener('pointermove',pointerMove)
  canvas.addEventListener('pointerdown',press)
  canvas.addEventListener('pointerup',release)
  canvas.addEventListener('pointercancel',()=>{pressed=null})
  canvas.addEventListener('pointerleave',()=>{pressed=null;hoverId='';request()})

  function displayDepth(volume:Volume,hover=false){
    const matched=queryHits?.has(volume.book.id)
    const extension=matched ? .66 : hover&&!queryHits ? .3 : 0
    return volume.homeDepth+extension
  }
  function request(){if(onReady&&!frame)frame=requestAnimationFrame(draw)}
  function draw(now:number){
    frame=0
    const dt=previous?Math.min((now-previous)/1000,1/30):1/60
    previous=now
    const targetLight=queryHits?.size ? .68 : 1
    const fade=(value:number,target:number)=>reduced.matches||Math.abs(value-target)<.004
      ?target:THREE.MathUtils.damp(value,target,13,dt)
    shelfLight=fade(shelfLight,targetLight)
    daylight.intensity=theme.key*shelfLight
    bounce.intensity=.35*shelfLight
    ambient.intensity=theme.fill*shelfLight
    let moving=shelfLight!==targetLight
    for(const v of volumes){
      const {book,object}=v
      const target=displayDepth(v,hoverId===book.id&&!lifted)
      const delta=target-object.position.z
      if(reduced.matches||Math.abs(delta)+Math.abs(v.depthSpeed)<.004){
        object.position.z=target
        v.depthSpeed=0
      }else{
        v.depthSpeed+=(145*delta-22*v.depthSpeed)*dt
        object.position.z+=v.depthSpeed*dt
        moving=true
      }
      const brightness=queryHits?(queryHits.has(book.id)?1.15:.34):1
      const current=fade(v.cover.color.r,brightness)
      v.cover.color.setScalar(current)
      v.spine.color.setScalar(current)
      moving||=current!==brightness
    }
    renderer.render(scene,camera)
    if(moving)request();else previous=0
  }

  function pose(id:string, home=false):BookPose|undefined{
    const volume=volumes.find(v=>v.book.id===id)
    if(!volume)return
    const {book,object}=volume
    const rect=canvas.getBoundingClientRect()
    const z=home?displayDepth(volume):object.position.z
    const yaw=book.angle-Math.atan2(camera.position.x-object.position.x,camera.position.z-z)
    const plane=new THREE.Vector3(0,0,book.depth*.5).applyEuler(object.rotation)
    plane.add(object.position)
    plane.z+=z-object.position.z
    const middle=plane.clone().project(camera)
    const top=plane.clone().add(new THREE.Vector3(0,book.height*.5,0)).project(camera)
    const bottom=plane.clone().add(new THREE.Vector3(0,-book.height*.5,0)).project(camera)
    const height=(top.y-bottom.y)*rect.height/2
    return {x:rect.left+(middle.x+1)*rect.width/2,y:rect.top+(1-middle.y)*rect.height/2,
      height,width:height*book.width/book.height,yaw:yaw*180/Math.PI}
  }

  resize()
  return {
    pose,
    take(id:string){
      const volume=volumes.find(v=>v.book.id===id)
      if(!volume)return
      const from=pose(id)
      lifted=id;hoverId='';canvas.style.cursor=''
      volume.object.visible=false
      renderer.render(scene,camera)
      request()
      const asset=coverTextures.get(id)
      const book=volume.book
      return {from,cover:book.finishedCover?book.cover:(asset?.preview??asset?.map.image.toDataURL('image/webp',.96)),color:book.color}
    },
    putBack(){
      const volume=volumes.find(v=>v.book.id===lifted)
      lifted=''
      if(!volume)return
      volume.object.position.z=displayDepth(volume)
      volume.depthSpeed=0
      volume.object.visible=true
      renderer.render(scene,camera)
      request()
    },
    filter(ids:Set<string>|null){queryHits=ids;request()},
    dispose(){
      onReady=false;sizeObserver.disconnect();cancelAnimationFrame(frame);canvas.remove()
      for(const {image,preview} of coverTextures.values()){
        image.onload=null
        if(preview)URL.revokeObjectURL(preview)
      }
      const materials=new Set<THREE.Material>()
      scene.traverse(o=>{if(o instanceof THREE.Mesh||o instanceof THREE.LineSegments){o.geometry.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m)}})
      for(const material of materials){if(material instanceof THREE.MeshStandardMaterial||material instanceof THREE.MeshBasicMaterial)material.map?.dispose();material.dispose()}
      renderer.dispose()
      renderer.forceContextLoss()
    }
  }
}
