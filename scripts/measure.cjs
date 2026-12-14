// node scripts/measure.cjs — rebuild all available rounds from local capture data.
const { existsSync, readFileSync, writeFileSync } = require('node:fs')
const { createHash } = require('node:crypto')
const { join } = require('node:path')
const assert = require('node:assert/strict')

const audit = join(__dirname, '..', 'audit')
const readJSON = file => JSON.parse(readFileSync(file, 'utf8'))
const targets = readJSON(join(audit, 'targets.json'))
const { width, height } = targets
const digest = createHash('sha256').update(readFileSync(join(audit, targets.image))).digest('hex')
assert.equal(digest, targets.sha256, '參考圖已更動，請重新標註參考圖座標')
const beforeCorners = [[364,336],[1684,336],[1974,1151],[74,1151]] // before/desktop.png, cover only

const normalize = xy => xy && xy.map((n, i) => +(n / (i % 2 ? height : width)).toFixed(6))
const subtract = (a,b) => a.map((x,i) => x - b[i])
const pair = xy => xy ? xy.join(', ') : '遮擋'
const signed = xy => xy.map(n => n > 0 ? '+' + n : n).join(', ')
const cornerNames = ['左後','右後','右前','左前']

function coverBox(corners) {
  const x = corners.map(p => p[0]), y = corners.map(p => p[1])
  return [Math.min(...x),Math.min(...y),Math.max(...x),Math.max(...y)]
}

function describe(box, points) {
  const [l,t,r,b] = box
  assert.ok(r > l && b > t && box.every(Number.isFinite), '外框座標有誤')
  const pixel = { box, center: [(l+r)/2,(t+b)/2], size: [r-l,b-t], ...points }
  const normalized = Object.fromEntries(Object.entries(pixel).map(([k,v]) => [k,normalize(v)]))
  return { pixel, normalized }
}

function measure(round, stats) {
  assert.deepEqual([stats.width,stats.height,stats.dpr], [width,height,1], round + ' 非標準驗收尺寸')
  const before = round === 'before'
  const corners = stats.corners ?? (before ? beforeCorners : null)
  assert.equal(corners?.length, 4, round + ' 缺書封四角資料')
  const cornerData = targets.corners.map((p,i) => ({
    label: cornerNames[i],
    reference: { pixel:p, normalized:normalize(p) },
    actual: { pixel:corners[i], normalized:normalize(corners[i]) },
    delta: subtract(corners[i], p)
  }))
  const objects = {}
  for (const [key,t] of Object.entries(targets.objects)) {
    const id = before && t.before ? t.before : key
    const root = stats.bounds[id]
    const isBook = key === 'BookBase'
    const reference = describe(isBook ? coverBox(targets.corners) : t.box, { contact:t.contact })
    const actual = root ? describe(isBook ? coverBox(corners) : root.box, { anchor:root.anchor }) : null
    const delta = actual && {
      box:subtract(actual.pixel.box, reference.pixel.box),
      center:subtract(actual.pixel.center, reference.pixel.center),
      size:subtract(actual.pixel.size, reference.pixel.size),
      bottom:actual.pixel.box[3] - reference.pixel.box[3]
    }
    objects[key] = {
      label:t.label, sourceKey:id, layer:targets.layers[t.layer], note:t.note,
      contactStatus:t.contact === null ? '遮擋' : t.estimated ? '推估' : '可見',
      reference, actual, delta
    }
  }
  return { round,width,height,referenceSHA256:digest,
    cornerSource:stats.corners ? '三維書封角點投影' : '原版桌面截圖人工讀值',
    corners:cornerData, objects }
}

function markdown(report) {
  const { round,corners,objects,cornerSource } = report
  const out = [
    '# ' + (round === 'before' ? '修改前' : 'Round ' + round) + '｜畫面對位',
    '',
    '以 [原圖](../reference.webp) 對照 [實際渲染](desktop.png) 和 [50% 疊圖](overlay.png)。座標原點為左上角，單位為像素。差值等於實測減原圖，正值代表偏右、偏下、較寬或較高。',
    '',
    '## 書封四角',
    '',
    '採用' + cornerSource + '。四角以後側上緣與前側下緣為準，排除書脊突起與投影。',
    '',
    '| 角點 | 原圖 x, y | 實測 x, y | Δx, Δy |',
    '|---|---:|---:|---:|',
    ...corners.map(c => '| ' + [c.label,pair(c.reference.pixel),pair(c.actual.pixel),signed(c.delta)].join(' | ') + ' |'),
    '',
    '## 各物件外框',
    '',
    '原圖依可見輪廓人工標註，邊緣有數像素判讀誤差。實測採整組幾何頂點投影，含遮擋部分，透明貼圖若以矩形建模也可能包含透明邊緣。樹冠或香煙等輪廓宜再看疊圖。外框用左、上、右、下表示，Δ中心為水平與垂直位移，Δ尺寸為寬與高的變化。',
    '',
    '| 物件 | 原圖外框 | 實測外框 | Δ中心 | Δ尺寸 | Δ下緣 |',
    '|---|---:|---:|---:|---:|---:|'
  ]
  for (const row of Object.values(objects)) {
    const { label,reference,actual,delta } = row
    const cells = actual ? [pair(actual.pixel.box),signed(delta.center),signed(delta.size),signed([delta.bottom])] : ['無資料','—','—','—']
    out.push('| ' + [label,pair(reference.pixel.box),...cells].join(' | ') + ' |')
  }
  out.push('',
    '## 原圖接地位置與遮擋',
    '',
    '接地點取最低可見的接地處，多處等高時選一處。「約」表示局部遮擋推估，無法辨認時標示「遮擋」。實測錨點為模型群組原點的投影，常在基座中心。兩者位置定義不同，故不直接相減。景深依原圖判讀，無法從單一視角確定背面深度。',
    '',
    '[完整座標資料](bounds.json) 含原圖與實測的中心、寬高、外框與對應點。水平數值除以 2048，垂直數值除以 1152，得到標準化座標。',
    '',
    '| 物件 | 原圖接地點 | 實測錨點 | 景深 | 原圖遮擋與判讀依據 |',
    '|---|---:|---:|---|---|')
  for (const row of Object.values(objects)) {
    const { label,reference,contactStatus,actual,layer,note } = row
    const contact = (contactStatus === '推估' ? '約 ' : '') + pair(reference.pixel.contact)
    out.push('| ' + [label,contact,actual ? pair(actual.pixel.anchor) : '—',layer,note].join(' | ') + ' |')
  }
  return out.join('\n') + '\n'
}

for (const round of ['before','A','B','C','D','E']) {
  const dir = join(audit, round)
  const capture = join(dir, 'desktop.json')
  if (!existsSync(capture)) continue
  const report = measure(round,readJSON(capture))
  writeFileSync(join(dir,'bounds.json'),JSON.stringify(report,null,2) + '\n')
  writeFileSync(join(dir,'bounds.md'),markdown(report))
  const missing = Object.values(report.objects).filter(row => !row.actual).map(row => row.sourceKey)
  console.log(round, Object.keys(report.objects).length, '個物件', missing.length ? '缺少 ' + missing.join(', ') : '均有資料')
}
