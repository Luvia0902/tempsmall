// Run with Playwright on NODE_PATH. "before" uses only the original archive.
// "E" serves the current production dist. Both servers bind to loopback only.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const http = require('node:http')
const { chromium } = require('playwright')
const { unzipSync } = require('fflate')
const root = path.resolve(__dirname, '..')
const round = process.argv[2]
assert.ok(['before','E'].includes(round), 'node scripts/bench.cjs before | E')

async function original() {
  const { build, normalizePath } = await import('vite')
  const archive = unzipSync(fs.readFileSync(path.join(root,'audit/original-source.zip')))
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yuhuang-baseline-'))
  const files = [], folders = new Set([dir])
  try {
    for (const [name,bytes] of Object.entries(archive)) {
      const rel = name.replaceAll('\\','/')
      if (!/^(src\/(scene\/(builders\/)?)?[A-Za-z]+\.ts|index\.html|package\.json|vite\.config\.ts)$/.test(rel)) continue
      const dest = path.join(dir,rel)
      fs.mkdirSync(path.dirname(dest), {recursive:true})
      for (let d = path.dirname(dest); d !== dir; d = path.dirname(d)) folders.add(d)
      fs.writeFileSync(dest,bytes,{flag:'wx'})
      files.push(dest)
    }
    // Reuse locked local dependencies, without installing anything or touching dist.
    // Mirror the two build options from the archived vite.config.ts.
    const config = fs.readFileSync(path.join(dir,'vite.config.ts'),'utf8')
    assert.match(config,/target:\s*'es2022'/)
    assert.match(config,/sourcemap:\s*false/)
    const result = await build({
      root:dir,configFile:false,logLevel:'error',
      resolve:{alias:{three:normalizePath(path.join(root,'node_modules','three'))}},
      build:{target:'es2022',sourcemap:false,write:false}
    })
    return new Map(result.output.map(o => ['/' + o.fileName,Buffer.from(o.type === 'chunk' ? o.code : o.source)]))
  } finally {
    for (const f of files) fs.unlinkSync(f)
    for (const d of [...folders].sort((a,b)=>b.length-a.length)) fs.rmdirSync(d)
  }
}

function production() {
  const dir = path.join(root,'dist')
  const files = new Map()
  for (const rel of fs.readdirSync(dir,{recursive:true})) {
    const file = path.join(dir,rel)
    if (fs.lstatSync(file).isFile()) files.set('/' + rel.replaceAll('\\','/'), fs.readFileSync(file))
  }
  assert.ok(files.has('/index.html'), 'Run npm run build first')
  return files
}

function serve(files) {
  const mime = {html:'text/html; charset=utf-8',js:'text/javascript',css:'text/css',json:'application/json',
    png:'image/png',jpg:'image/jpeg',webp:'image/webp',glb:'model/gltf-binary',svg:'image/svg+xml',woff2:'font/woff2'}
  return http.createServer((req,res)=>{
    const key = decodeURIComponent(req.url.split('?')[0])
    const bytes = files.get(key === '/' ? '/index.html' : key)
    if (!bytes) return res.writeHead(404).end()
    res.writeHead(200,{'Content-Type':mime[key === '/' ? 'html' : key.split('.').at(-1)] || 'application/octet-stream',
      'Cache-Control':'no-store','Content-Length':bytes.length})
    res.end(bytes)
  })
}

// Runs before application scripts, so paint events are collected even if the
// main thread is busy building the book. No updates to application source.
function collect() {
  const raf = () => new Promise(resolve => requestAnimationFrame(resolve))
  const delay = ms => new Promise(resolve => setTimeout(resolve,ms))
  const now = () => performance.now()
  let uiFCP = null, uiButton = null
  new PerformanceObserver(list=>{
    for (const e of list.getEntries()) if (e.name === 'first-contentful-paint') uiFCP = e.startTime
  }).observe({type:'paint',buffered:true})
  if (PerformanceObserver.supportedEntryTypes.includes('element')) {
    const observer = new MutationObserver(()=>{
      const button = document.getElementById('btn-reset-view')
      if (button) {
        button.setAttribute('elementtiming','reset')
        observer.disconnect()
      }
    })
    observer.observe(document,{childList:true,subtree:true})
    new PerformanceObserver(list=>{
      for (const e of list.getEntries()) if (e.identifier === 'reset' && !uiButton) uiButton = e.startTime
    }).observe({type:'element',buffered:true})
  }
  window.__bench = (async()=>{
    await new Promise(resolve=>document.addEventListener('DOMContentLoaded',resolve,{once:true}))
    while (!window.__bookScene) await raf()
    const s = window.__bookScene, {renderer:r,camera:c,controls} = s
    await s.ready
    const readyMs = now(), gl = r.getContext()
    const pixel = new Uint8Array(4)
    const sync = () => {
      gl.readPixels(gl.drawingBufferWidth >> 1, gl.drawingBufferHeight >> 1,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
      if (gl.isContextLost() || !pixel[3]) throw Error('No completed WebGL frame')
      return now()
    }
    // Original scene renders synchronously. Newer versions schedule a frame on demand.
    if (s.requestRender) { s.requestRender(); await raf() }
    const sceneDrawnMs = sync()
    const render = {...r.info.render}, memory = {...r.info.memory}
    await raf()
    const sceneVisibleEstimateMs = now()
    const idleStart = now(), first = r.info.render.frame
    await delay(500)
    const idle = {elapsedMs:now()-idleStart,extraFrames:r.info.render.frame-first}
    const axis = c.position.clone().set(0,1,0)
    const samples = []
    // One warm-up frame plus six measured steps. Let the actual application
    // perform the render, then wait for completion instead of timing RAF dispatch.
    for (let i=0; i<7; i++) {
      const prev = r.info.render.frame
      c.position.sub(controls.target).applyAxisAngle(axis,0.012).add(controls.target)
      controls.update()
      s.requestRender?.()
      await raf()
      if (r.info.render.frame <= prev) throw Error('Camera moved without rendering')
      samples.push(sync())
    }
    const gpu = gl.getExtension('WEBGL_debug_renderer_info')
    const resources = [...performance.getEntriesByType('navigation'),...performance.getEntriesByType('resource')]
      .map(e=>({path:new URL(e.name).pathname,bytes:e.encodedBodySize}))
    return {
      width:innerWidth,height:innerHeight,dpr:devicePixelRatio,
      renderer:gpu ? gl.getParameter(gpu.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
      uiFCP:uiFCP ?? performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? null,
      uiButton,resetVisible:!!document.getElementById('btn-reset-view')?.getClientRects().length,
      readyMs,sceneDrawnMs,sceneVisibleEstimateMs,render,memory,idle,
      frameMs:samples.slice(1).map((t,i)=>t-samples[i]),
      fps:6000/(samples.at(-1)-samples[0]),
      resources,totalBytes:resources.reduce((sum,r)=>sum+r.bytes,0)
    }
  })()
}

async function measure(browser,url,width,height) {
  const mobile = width < 500, errors = [], warnings = []
  const ctx = await browser.newContext({viewport:{width,height},deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile})
  try {
    const page = await ctx.newPage()
    page.on('pageerror',e=>errors.push(String(e)))
    page.on('requestfailed',r=>errors.push(r.url() + ' ' + r.failure()?.errorText))
    page.on('response',r=>{if (r.status() >= 400) errors.push(r.status()+' '+r.url())})
    page.on('console',m=>{
      if (m.type() === 'error') errors.push(m.text())
      if (m.type() === 'warning') warnings.push(m.text())
    })
    await page.addInitScript(collect)
    await page.goto(url,{waitUntil:'domcontentloaded',timeout:45000})
    const data = await page.evaluate(()=>Promise.race([window.__bench,new Promise((_,reject)=>{
      setTimeout(()=>reject(Error('Benchmark timed out')),45000)
    })]))
    return {...data,errors,warnings:[...new Set(warnings)]}
  } finally { await ctx.close() }
}

async function run() {
  const files = round === 'before' ? await original() : production()
  const server = serve(files)
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  let browser
  try {
    const url = 'http://127.0.0.1:' + server.address().port + '/'
    browser = await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
    const report = {
      round,browser:browser.version(),
      method:'Fresh browser contexts, loopback uncompressed, DPR 1. Milliseconds since navigation. UI from Paint Timing and reset button Element Timing. Full scene estimated by synchronized center read after ready, then next RAF. Idle window 500 ms. One warm-up plus six synchronized orbit frames. Single run per viewport, no physical display measurement.'
    }
    for (const [key,w,h] of [['desktop',2048,1152],['mobile',390,844]]) {
      const d = report[key] = await measure(browser,url,w,h)
      console.log(key,'FCP',d.uiFCP,'button',d.uiButton,'scene',d.sceneVisibleEstimateMs,
        'calls',d.render.calls,'triangles',d.render.triangles,'fps',d.fps,'idle',d.idle,'errors',d.errors)
    }
    fs.writeFileSync(path.join(root,'audit',round,'bench.json'),JSON.stringify(report,null,2)+'\n')
  } finally {
    await browser?.close()
    server.close()
  }
}
run().catch(e=>{console.error(e);process.exitCode=1})
