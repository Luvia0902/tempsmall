// Production-build verification. Requires Playwright (Chromium) and sharp on NODE_PATH.
const {chromium}=require('playwright'), sharp=require('sharp')
const fs=require('node:fs'), path=require('node:path')
const label=process.argv[2] || 'E'
const out='audit/'+label
const full=process.argv.includes('--full')
fs.mkdirSync(out,{recursive:true})
async function capture(browser,url,width,height){
 const mobile=width<500, mode=mobile?'mobile':'desktop'
 const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile})
 const page=await ctx.newPage(), errors=[],warnings=[]
 page.on('pageerror',e=>errors.push(String(e)))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text()); if(m.type()==='warning')warnings.push(m.text())})
 page.on('response',r=>{if(r.status()>=400) errors.push(r.status()+' '+r.url())})
 await page.goto(url)
 await page.waitForFunction(()=>window.__bookScene,undefined,{timeout:30000}).catch(e=>{throw Error(errors.join('\n')||e)})
 const data=await page.evaluate(async full=>{
   const s=window.__bookScene, {scene,camera:c,renderer:r}=s
   const raf=()=>new Promise(res=>requestAnimationFrame(res))
   await s.ready
   await raf()
   const gl=r.getContext()
   // Synchronize submitted work even in a software WebGL implementation.
   r.render(scene,c); gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4))
   const complete=performance.now()
   await raf()
   const firstPaint=performance.getEntriesByName('first-contentful-paint')[0]?.startTime
   const renderer=gl.getExtension('WEBGL_debug_renderer_info')
   const stats={width:innerWidth,height:innerHeight,dpr:devicePixelRatio,renderer:renderer?gl.getParameter(renderer.UNMASKED_RENDERER_WEBGL):null,
     uiFCP:firstPaint,sceneReadyUpperBound:complete,render:{...r.info.render},memory:{...r.info.memory},
     resources:performance.getEntriesByType('resource').map(e=>[e.name.split('/').pop(),e.encodedBodySize]),
     camera:{position:c.position.toArray(),target:s.controls.target.toArray(),fov:c.fov,near:c.near,far:c.far,aspect:c.aspect,zoom:c.zoom},
     bounds:{},hud:!!document.querySelector('#btn-reset-view').getClientRects().length}
   if(full){
     await raf()
     const times=[]
     for(let i=0;i<=14;i++){
       c.position.x+=(i<7?1:i<14?-1:0)*.12
       s.controls.update()
       if(s.requestRender)s.requestRender()
       times.push(await raf())
     }
     stats.fps=14000/(times.at(-1)-times[0])
     s.resetCamera()
     await raf();await raf()
   }
   // Project actual triangle vertices, not the eight corners of a world AABB.
   const point=c.position.clone(), matrix=c.matrix.clone(), transform=c.matrix.clone()
   const project=(p)=>{p.project(c);return [(p.x+1)*innerWidth/2,(1-p.y)*innerHeight/2]}
   const visit=(root,id)=>{
     let x1=Infinity,y1=Infinity,x2=-Infinity,y2=-Infinity
     root.traverseVisible(o=>{
       if(!o.isMesh||o.userData.ignoreBounds||!o.material.visible||o.material.isShadowMaterial)return
       const pos=o.geometry.attributes.position
       for(let i=0;i<(o.isInstancedMesh?o.count:1);i++){
        transform.copy(o.matrixWorld)
        if(o.isInstancedMesh){o.getMatrixAt(i,matrix);transform.multiply(matrix)}
        for(let v=0;v<pos.count;v++){
         const [x,y]=project(point.fromBufferAttribute(pos,v).applyMatrix4(transform))
         x1=Math.min(x,x1);y1=Math.min(y,y1);x2=Math.max(x,x2);y2=Math.max(y,y2)
        }
       }
     })
     if(isFinite(x1))stats.bounds[id]={box:[x1,y1,x2,y2].map(Math.round),anchor:project(root.getWorldPosition(point)).map(Math.round),world:root.position.toArray()}
   }
   stats.corners=scene.getObjectByName('BookBase').userData.corners?.map(a=>project(point.fromArray(a)).map(Math.round))
   scene.updateMatrixWorld(true)
   scene.children.forEach((o,i)=>{
     if(o.isGroup)visit(o,(o.name||'object')+(stats.bounds[o.name]||!o.name?'_'+i:''))
   })
   return stats
 },full)
 if(!mobile)await page.locator('#hud').evaluate(e=>e.classList.add('hidden'))
 const shot=await page.screenshot({path:out+'/'+mode+'.png'})
 if(!mobile){
   const ref='audit/reference.webp'
   const a=await sharp(ref).removeAlpha().raw().toBuffer()
   const b=await sharp(shot).removeAlpha().raw().toBuffer()
   if(a.length!==b.length||b.length!==2048*1152*3)throw Error('Unexpected screenshot dimensions')
   for(let i=0;i<b.length;i++)b[i]=(a[i]+b[i]+1)>>1
   await sharp(b,{raw:{width,height,channels:3}}).png().toFile(out+'/overlay.png')
   await sharp({create:{width:width*2,height,channels:3,background:'white'}}).composite([{input:ref,left:0,top:0},{input:shot,left:width,top:0}]).png().toFile(out+'/pair.png')
   if(full){
    data.orbit=await page.evaluate(async()=>{
      const s=window.__bookScene,c=s.camera,t=s.controls.target
      const old=c.position.clone()
      c.position.sub(t).applyAxisAngle(t.clone().set(0,1,0),.58).multiplyScalar(.91).add(t)
      s.controls.update()
      s.renderer.render(s.scene,c)
      return old.distanceTo(c.position)
    })
    await page.screenshot({path:out+'/orbit.png'})
   }
 }
 if(full){
   await page.evaluate(()=>{document.querySelector('#hud').classList.remove('hidden');const s=window.__bookScene;s.camera.position.x+=3;s.controls.update()})
   await page.locator('#btn-reset-view').click()
   data.resetError=await page.evaluate(()=>{const s=window.__bookScene;return s.camera.position.distanceTo(s.defaultCamPos)+s.controls.target.distanceTo(s.defaultCamTarget)})
 }
 data.uiFCP=await page.evaluate(()=>performance.getEntriesByName('first-contentful-paint')[0]?.startTime)
 data.errors=errors;data.warnings=[...new Set(warnings)]
 fs.writeFileSync(out+'/'+mode+'.json',JSON.stringify(data,null,2))
 console.log(mode, data.uiFCP,data.sceneReadyUpperBound,data.render,data.fps,data.resetError,errors)
 await ctx.close()
}
;(async()=>{
 const server=await (await import('vite')).preview({preview:{port:0,host:'127.0.0.1',open:false}})
 let browser
 try{
   const url='http://127.0.0.1:'+server.httpServer.address().port+'/'
   browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
   await capture(browser,url,2048,1152)
   if(!process.argv.includes('--quick'))await capture(browser,url,390,844)
 }finally{await browser?.close();server.httpServer.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
