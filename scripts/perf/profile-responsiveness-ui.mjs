import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { enableHiddenFrames, launchBuiltElectron, stopBuiltElectron } from '../lib/electron-test-app.mjs'
import { sleep } from '../lib/cdp.mjs'
import { waitFor, pm } from '../lib/multi-window.mjs'
import { pressKey, typeTextLikeUser } from '../lib/human-input.mjs'

// Generated, private-data-free fixtures. Hidden windows never take native focus.
// PERF_TRACE=1 measures diagnostic overhead separately; default measures normal use.
// PERF_LABEL / PERF_SECTIONS tune a run; artifacts and CPU profiles stay in TEMP.
// PERF_TIMELINE=1 / PERF_MUTATIONS=1 are optional diagnostics with extra overhead.
const root = await mkdtemp(join(tmpdir(), 'qtext-responsiveness-'))
const sectionCount = Number(process.env.PERF_SECTIONS || 240)
const label = process.env.PERF_LABEL || 'current'
const image = './fixture.svg'
const imageSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="240"><rect width="640" height="240" fill="#dde5ee"/></svg>'
const probe = 'Responsiveness probe.'
const original = '# Performance fixture\n\n' + probe + '\n\n' + Array.from({ length: sectionCount }, (_, i) => [
  `## Section ${i}`,
  `段落 ${i}：编辑器性能检查，包含中文、English 和 **重点文字**，保留原始 Markdown。`.repeat(3),
  `### Detail ${i}`,
  `- Item ${i} alpha\n- Item ${i} beta\n  - Nested item ${i}`,
  i % 10 === 0 ? '| A | B |\n| --- | --- |\n| left | right |' : '',
  i % 12 === 0 ? '```js\nconst fixture = ' + i + '\nconsole.log(fixture)\n```\n\n![fixture](' + image + ')' : '',
  `Continuation ${i}. Text with enough content to wrap and exercise scrolling.`
].filter(Boolean).join('\n\n')).join('\n\n') + '\n'
assert.ok(original.length < 400000, 'fixture must mount rich mode by default')
const small = join(root, 'small.md')
const large = join(root, 'large.md')
await writeFile(join(root, 'fixture.svg'), imageSvg)
await writeFile(join(root, 'original.md'), original)
await writeFile(small, '# Small\n\nShort note.\n')
await writeFile(large, original)
console.log('ARTIFACTS', root)
const started = performance.now()
const app = await launchBuiltElectron({
  profileDir: join(root, 'profile'), port: 27400 + process.pid % 200,
  appArgs: ['--tabs', small, large], inputTrace: process.env.PERF_TRACE === '1'
})
const send = (...args) => app.send(...args)
const quantiles = values => {
  const a = [...values].sort((a, b) => a - b)
  return { n: a.length, p50: a[Math.floor(a.length * .5)] || 0, p95: a[Math.min(a.length - 1, Math.floor(a.length * .95))] || 0, max: a.at(-1) || 0 }
}
const result = { label, root, trace: process.env.PERF_TRACE === '1', chars: original.length, sectionCount, phases: {} }
const timelines = process.env.PERF_TIMELINE === '1'
let timeline = null
let traceDone
app.ws.addEventListener('message', event => {
  if (!timelines) return
  const message = JSON.parse(event.data)
  if (message.method === 'Tracing.dataCollected' && timeline) timeline.push(...message.params.value)
  if (message.method === 'Tracing.tracingComplete') traceDone?.()
})
const phase = async (name, action, settle = 1200) => {
  if (timelines) {
    timeline = []
    await send('Tracing.start', { categories: 'devtools.timeline,disabled-by-default-devtools.timeline,disabled-by-default-devtools.timeline.stack' + (process.env.PERF_INVALIDATIONS === '1' ? ',disabled-by-default-devtools.timeline.invalidationTracking' : ''), transferMode: 'ReportEvents' })
  }
  await app.evaluate(`(() => { const d = window.__perfRun; d.longtasks = []; d.frames = []; d.inputs = []; d.delays = []; d.last = performance.now(); d.recording = true; return true })()`)
  await send('Performance.enable')
  await send('Profiler.enable')
  await send('Profiler.start')
  const before = (await send('Performance.getMetrics')).result.metrics
  const begin = performance.now()
  const detail = await action()
  await sleep(settle)
  const elapsedMs = performance.now() - begin
  const profile = (await send('Profiler.stop')).result.profile
  const after = (await send('Performance.getMetrics')).result.metrics
  const data = await app.evaluate(`(() => { const d = window.__perfRun; d.recording = false; return { longtasks:d.longtasks, frames:d.frames, inputs:d.inputs, delays:d.delays } })()`)
  const prev = Object.fromEntries(before.map(m => [m.name, m.value]))
  const metrics = Object.fromEntries(after.filter(m => /Duration|Count$|JSHeapUsedSize/.test(m.name)).map(m => [m.name, +(m.value - (prev[m.name] || 0)).toFixed(4)]))
  const byId = new Map(profile.nodes.map(n => [n.id, n]))
  const self = new Map()
  for (let i = 0; i < (profile.samples || []).length; i++) self.set(profile.samples[i], (self.get(profile.samples[i]) || 0) + (profile.timeDeltas?.[i] || 0))
  const hottest = [...self].sort((a,b) => b[1] - a[1]).slice(0, 16).map(([id, us]) => ({ fn: byId.get(id).callFrame.functionName, ms: +(us/1000).toFixed(1), file: byId.get(id).callFrame.url.split('/').at(-1), line: byId.get(id).callFrame.lineNumber + 1 }))
  let layoutTimeline
  if (timelines) {
    const done = new Promise(resolve => { traceDone = resolve })
    await send('Tracing.end')
    await done
    await writeFile(join(root, name + '.timeline.json'), JSON.stringify({ traceEvents: timeline }))
    const totals = new Map()
    for (const entry of timeline) {
      if (entry.ph !== 'X' || !['Layout', 'UpdateLayoutTree'].includes(entry.name)) continue
      const stack = entry.args?.beginData?.stackTrace || entry.args?.stackTrace
      const caller = stack?.[0]
      const key = entry.name + ' ' + (caller ? `${caller.functionName}:${caller.lineNumber} ${caller.url.split('/').at(-1)}` : '(frame)')
      totals.set(key, (totals.get(key) || 0) + (entry.dur || 0) / 1000)
    }
    layoutTimeline = Object.fromEntries([...totals].sort((a, b) => b[1] - a[1]).slice(0, 20).map(([key, ms]) => [key, +ms.toFixed(1)]))
    console.log(name, 'LAYOUT', JSON.stringify(layoutTimeline))
    timeline = null
  }
  await writeFile(join(root, name + '.cpuprofile'), JSON.stringify(profile))
  result.phases[name] = { elapsedMs: Math.round(elapsedMs), detail, longtasks: data.longtasks, frames: quantiles(data.frames), input: quantiles(data.inputs), eventLoop: quantiles(data.delays), metrics, hottest, layoutTimeline }
  await writeFile(join(root, 'results.json'), JSON.stringify(result, null, 2))
  console.log(name, JSON.stringify({ longtasks: data.longtasks, frame: quantiles(data.frames), input: quantiles(data.inputs), detail }))
}
const chooseTab = async title => {
  await app.evaluate(`(() => { const t = [...document.querySelectorAll('.tab')].find(n => n.querySelector('.tab-title')?.textContent === ${JSON.stringify(title)}); t.click(); })()`)
  await waitFor(() => app.evaluate(`document.querySelector('.tab.active .tab-title')?.textContent === ${JSON.stringify(title)}`), 'active tab ' + title)
}
try {
  await enableHiddenFrames(app)
  await waitFor(() => app.evaluate(`(${pm})?.textContent.includes('Continuation ${sectionCount - 1}')`), 'fixture fully mounted', 60000)
  result.launchToReadyMs = Math.round(performance.now() - started)
  result.domNodes = await app.evaluate(`(${pm}).querySelectorAll('*').length`)
  await sleep(2000)
  await app.evaluate(`(() => {
    const d = window.__perfRun = { recording: false, longtasks: [], frames: [], inputs: [], delays: [] }
    let previous = performance.now()
    const frame = now => { if(d.recording) d.frames.push(now - previous); previous = now; d.raf = requestAnimationFrame(frame) }
    d.raf = requestAnimationFrame(frame)
    d.observer = new PerformanceObserver(list => { if(d.recording) for(const t of list.getEntries()) d.longtasks.push(+t.duration.toFixed(1)) })
    d.observer.observe({type:'longtask',buffered:false})
    let last = performance.now()
    d.timer = setInterval(() => { const now = performance.now(); if(d.recording) d.delays.push(now-last); last = now },16)
    document.addEventListener('beforeinput', () => { d.before = performance.now() }, true)
    document.addEventListener('input', () => { if(d.recording && d.before != null) d.inputs.push(performance.now()-d.before); d.before = null }, true)
    return true
  })()`)
  await phase('idle', async () => {
    await sleep(2500)
    return (await send('Memory.getDOMCounters')).result
  }, 300)
  await phase('tab-switch', async () => {
    const timings = []
    for(let i = 0; i < 4; i++) {
      await chooseTab('small.md')
      await sleep(200)
      const at = performance.now()
      await chooseTab('large.md')
      await app.evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
      timings.push(Math.round(performance.now() - at))
      await sleep(200)
    }
    return timings
  })
  await app.evaluate(`(() => {
    const e = ${pm}; const p = [...e.querySelectorAll('p')].find(n => n.textContent === ${JSON.stringify(probe)})
    p.scrollIntoView({block:'center',behavior:'instant'}); const r = document.createRange(); r.selectNodeContents(p); r.collapse(false)
    const s = getSelection(); s.removeAllRanges(); s.addRange(r); e.focus(); return true
  })()`)
  await phase('typing', async () => {
    const roundtrips = []
    for(const ch of 'abcdefghijklmnopqrstuvwx') {
      const start = performance.now()
      await typeTextLikeUser(send, ch, { delayMs: 0 })
      roundtrips.push(Math.round(performance.now() - start))
      await sleep(90)
    }
    return quantiles(roundtrips)
  }, 2200)
  assert.ok(await app.evaluate(`(${pm}).textContent.includes(${JSON.stringify(probe + 'abcdefghijklmnopqrstuvwx')})`))
  await phase('backspace', async () => { for(let i = 0; i < 6; i++) await pressKey(send,{key:'Backspace',delayMs:30}) })
  // A real outline panel is needed: scrollspy's React renders and geometry
  // caching are absent when it is closed.
  await app.evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(n=>n.offsetParent && /大纲|Outline/i.test(n.title || n.getAttribute('aria-label') || '')); if(!b.classList.contains('active')) b.click() })()`)
  await waitFor(() => app.evaluate("document.querySelectorAll('.outline-item').length > 10"), 'outline visible')
  await sleep(1200)
  if (process.env.PERF_MUTATIONS === '1') await app.evaluate(`(() => {
    const counts = window.__perfMutations = {}
    window.__perfMutationObserver = new MutationObserver(records => {
      for (const r of records) {
        const el = r.target
        const key = el.tagName + '.' + String(el.className).split(' ').slice(0,3).join('.') + ':' + r.attributeName
        const stat = counts[key] ||= { count: 0, unchanged: 0, example: null }
        const next = el.getAttribute(r.attributeName)
        stat.count++
        if (next === r.oldValue) stat.unchanged++
        else if (!stat.example) stat.example = [r.oldValue?.slice(0, 160), next?.slice(0, 160)]
      }
    })
    window.__perfMutationObserver.observe(document.querySelector('.app'), { subtree: true, attributes: true, attributeOldValue: true })
  })()`)
  await phase('scroll-outline', async () => {
    const point = await app.evaluate(`(() => { const h=(${pm}).closest('.editor-scroll'); const r=h.getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2,top:h.scrollTop,height:h.clientHeight,scrollHeight:h.scrollHeight} })()`)
    console.log('SCROLL_POINT',JSON.stringify(point),await app.evaluate(`document.elementFromPoint(${point.x},${point.y})?.outerHTML.slice(0,240)`))
    await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:point.x,y:point.y})
    for(let i=0;i<130;i++) {
      await send('Input.dispatchMouseEvent',{type:'mouseWheel',x:point.x,y:point.y,deltaX:0,deltaY:170})
      await sleep(25)
    }
    const top = await app.evaluate(`(${pm}).closest('.editor-scroll').scrollTop`)
    assert.ok(top > point.top + 2000, 'native wheel actually scrolls the editor: ' + JSON.stringify({point, top}))
    return {from:point.top,to:top}
  })
  if (process.env.PERF_MUTATIONS === '1') {
    const mutations = await app.evaluate(`(() => { window.__perfMutationObserver.disconnect(); return window.__perfMutations })()`)
    await writeFile(join(root, 'scroll-mutations.json'), JSON.stringify(mutations, null, 2))
  }
  await phase('save', async () => {
    assert.equal(await app.evaluate(`(() => { const b = document.querySelector('.hm-save-fab'); if(!b) return false; b.click(); return true })()`), true, 'save control visible')
    await waitFor(async () => (await readFile(large,'utf8')).includes(probe + 'abcdefghijklmnopqr'), 'save reached disk',30000)
  }, 800)
  const saved = await readFile(large,'utf8')
  assert.equal(saved, original.replace(probe, probe + 'abcdefghijklmnopqr'), 'performance run preserves exact source bytes')
  assert.equal(await app.evaluate(`[...document.querySelectorAll('.hm-toast-msg')].some(n=>/不一致|暂停|Save paused/.test(n.textContent))`),false)
  await writeFile(join(root, 'results.json'),JSON.stringify(result,null,2))
  console.log('PASS responsiveness measurements and exact saved bytes:',join(root,'results.json'))
} finally {
  await stopBuiltElectron(app)
}
