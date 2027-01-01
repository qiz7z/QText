import assert from 'node:assert/strict'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { launchBuiltElectron, stopBuiltElectron, enableHiddenFrames } from './lib/electron-test-app.mjs'
import { sleep } from './lib/cdp.mjs'
import { pm, waitFor } from './lib/multi-window.mjs'

const root = await mkdtemp(join(tmpdir(), 'qtext-outline-follow-'))
const file = join(root, 'outline.md')
await writeFile(file, '# Document\n\n' + Array.from({length:100}, (_,i) => `## Section ${i}\n\n${'Body paragraph. '.repeat(35)}\n\n`).join('') + '\n\n' + 'Trailing body. '.repeat(1200) + '\n')
const app = await launchBuiltElectron({profileDir:join(root,'profile'),port:28900+process.pid%90,appArgs:[file]})
const openOutline = async () => {
  await app.evaluate(`(() => {
    const button = [...document.querySelectorAll('button')].find(n=>n.offsetParent && /大纲|Outline/i.test(n.title || n.getAttribute('aria-label') || ''))
    if (button && !button.classList.contains('active')) button.click()
  })()`)
  await waitFor(() => app.evaluate('document.querySelectorAll(".outline-item").length >= 100'), 'outline mounted')
}
try {
  await enableHiddenFrames(app)
  await waitFor(() => app.evaluate(`(${pm})?.querySelectorAll('h2').length === 100`),'fixture mounted')
  await openOutline()
  await sleep(800)
  await app.evaluate(`(() => {
    const original = Element.prototype.getBoundingClientRect
    const scrollDescriptor = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop')
    window.__outlineLayoutProbe = {original,scrollDescriptor,reads:0,scrollReads:0,active:[]}
    Object.defineProperty(Element.prototype, 'scrollTop', {
      ...scrollDescriptor,
      get() {
        if (this.matches('.outline-list') && /at follow\\b/.test(new Error().stack)) window.__outlineLayoutProbe.scrollReads++
        return scrollDescriptor.get.call(this)
      }
    })
    Element.prototype.getBoundingClientRect = function(...args) {
      if (this.matches('.outline-list, .outline-item')) window.__outlineLayoutProbe.reads++
      return original.apply(this,args)
    }
    window.__outlineLayoutProbe.observer = new MutationObserver(() => {
      const title=document.querySelector('.outline-item.active')?.title
      if(title && window.__outlineLayoutProbe.active.at(-1)!==title) window.__outlineLayoutProbe.active.push(title)
    })
    window.__outlineLayoutProbe.observer.observe(document.querySelector('.outline-list'),{subtree:true,attributes:true,attributeFilter:['class']})
  })()`)
  for (const index of [5,15,30,50,75,99]) {
    await app.evaluate(`(() => {
      const editor=${pm}, host=editor.closest('.editor-scroll'), heading=editor.querySelectorAll('h2')[${index}]
      const top=heading.getBoundingClientRect().top-host.getBoundingClientRect().top+host.scrollTop
      host.scrollTop=top-70
    })()`)
    await waitFor(() => app.evaluate(`document.querySelector('.outline-item.active')?.title === 'Section ${index}'`),`section ${index} active`)
    await sleep(100)
  }
  const probe = await app.evaluate(`(() => {
    const p=window.__outlineLayoutProbe
    Element.prototype.getBoundingClientRect=p.original; Object.defineProperty(Element.prototype,'scrollTop',p.scrollDescriptor); p.observer.disconnect()
    return {reads:p.reads,scrollReads:p.scrollReads,active:p.active}
  })()`)
  console.log('outline scroll-follow reads',JSON.stringify(probe))
  assert.ok(probe.active.length>=6,'scroll must actually change the active heading')
  assert.equal(probe.reads,0,'active-index-only updates must use cached outline geometry, not synchronous layout reads')
  assert.equal(probe.scrollReads,0,'follow must not read scrollTop after React changes the active class')
  const comfortable = () => app.evaluate(`(() => {
    const panel=document.querySelector('.outline-list'), active=panel?.querySelector('.outline-item.active')
    if(!panel || !active) return false
    const p=panel.getBoundingClientRect(),r=active.getBoundingClientRect()
    return Math.abs((r.top+r.bottom)/2-(p.top+p.bottom)/2)<Math.max(30,p.height*.26)
  })()`)
  assert.equal(await comfortable(),true,'last heading can center using the end spacer')
  await app.send('Emulation.setDeviceMetricsOverride',{width:1280,height:520,deviceScaleFactor:1,mobile:false})
  await app.evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
  await waitFor(comfortable,'active row follows a real panel resize')
  // Manual outline scrolling stays under user control when active index does
  // not change (and must not immediately bounce back to the last heading).
  await app.evaluate("document.querySelector('.outline-list').scrollTop=0")
  await sleep(300)
  assert.equal(await app.evaluate("document.querySelector('.outline-list').scrollTop"),0)
  console.log('PASS outline follow: no active-only layout reads, six headings, end centering, resize and manual scroll')
} finally {
  await app.evaluate(`(() => {const p=window.__outlineLayoutProbe;if(p){Element.prototype.getBoundingClientRect=p.original;Object.defineProperty(Element.prototype,'scrollTop',p.scrollDescriptor);p.observer?.disconnect()}})()`).catch(()=>{})
  await stopBuiltElectron(app,{removeProfile:true})
}
