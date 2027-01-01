import assert from 'node:assert/strict'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { launchBuiltElectron, enableHiddenFrames, stopBuiltElectron } from './lib/electron-test-app.mjs'
import { pm, waitFor } from './lib/multi-window.mjs'
import { sleep } from './lib/cdp.mjs'

const root = await mkdtemp(join(tmpdir(), 'qtext-outline-navigation-'))
const file = join(root, 'outline.md')
const image = 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="680" height="420"><rect width="680" height="420" fill="#ddd"/></svg>').toString('base64')
await writeFile(file, '# Document\n\n' + Array.from({ length: 18 }, (_, i) => `## Section ${i}\n\nText ${i}\n\n### Target ${i}\n\n![fixture](${image})\n\n`).join(''))
const app = await launchBuiltElectron({ profileDir: join(root, 'profile'), port: 26600 + process.pid % 100, appArgs: [file] })
const target = (i) => `[...(${pm}).querySelectorAll('h3')].find(n => n.textContent === 'Target ${i}')`
const inView = (i) => app.evaluate(`(() => {
  const el = ${target(i)}
  if (!el?.getClientRects().length) return false
  const r = el.getBoundingClientRect(), h = el.closest('.editor-scroll').getBoundingClientRect()
  return r.top >= h.top && r.bottom <= h.bottom
})()`)
const jump = async (i) => {
  await app.evaluate(`[...document.querySelectorAll('.outline-item')].find(n => n.textContent.trim() === 'Target ${i}').click()`)
  await waitFor(() => inView(i), `target ${i} fully visible`)
}
try {
  await enableHiddenFrames(app)
  await waitFor(() => app.evaluate(`(${pm})?.querySelectorAll('h3').length === 18`), 'document loaded')
  await app.evaluate(`(() => { const b = [...document.querySelectorAll('button')].find(n => n.offsetParent && /大纲|Outline/i.test(n.title || n.getAttribute('aria-label') || '')); if (b && !b.classList.contains('active')) b.click() })()`)
  await waitFor(() => app.evaluate("!!document.querySelector('.outline-item')"), 'outline open')
  if (!(await app.evaluate(`[...document.querySelectorAll('.outline-item')].some(n => n.textContent.trim() === 'Target 17')`))) {
    await app.evaluate("document.querySelector('.outline-head-btn').click()")
  }
  await waitFor(() => app.evaluate(`[...document.querySelectorAll('.outline-item')].some(n => n.textContent.trim() === 'Target 17')`), 'nested headings listed')
  for (const height of [680, 520]) {
    await app.send('Emulation.setDeviceMetricsOverride', { width: 1280, height, deviceScaleFactor: 1, mobile: false })
    await app.evaluate(`(${pm}).dispatchEvent(new CustomEvent('hm-heading-fold', {bubbles:true,detail:{action:'foldAll'}}))`)
    await sleep(200)
    await jump(12)
    await sleep(850)
    assert.ok(await inView(12), 'fold reveal remains aligned after settling')
    await app.evaluate(`[...document.querySelectorAll('.outline-item')].find(n => n.textContent.trim() === 'Target 17').click()`)
    await jump(1)
    await sleep(800)
    assert.ok(await inView(1), 'last clicked heading wins')
  }
  // Real native input must take over while a jump is still in progress, not
  // merely after the target first enters the viewport. Keep these separate
  // from fixture-only scrollIntoView calls in the broader folding test.
  const host = `(${pm}).closest('.editor-scroll')`
  const scrollState = () => app.evaluate(`(() => {
    const h = ${host}
    const r = h.getBoundingClientRect()
    return { top: h.scrollTop, anchor: h.style.overflowAnchor, behavior: h.style.scrollBehavior,
      x: r.right - 30, y: r.top + r.height / 2 }
  })()`)
  await waitFor(async () => (await scrollState()).anchor !== 'none', 'previous jump completed')
  const before = await scrollState()
  for (const input of ['mouseWheel', 'mousePressed']) {
    await app.evaluate(`[...document.querySelectorAll('.outline-item')].find(n => n.textContent.trim() === 'Target 17').click()`)
    await waitFor(async () => (await scrollState()).anchor === 'none', 'jump started before input')
    const point = await scrollState()
    if (input === 'mouseWheel') {
      await app.send('Input.dispatchMouseEvent', { type: input, x: point.x, y: point.y, deltaX: 0, deltaY: -100 })
    } else {
      await app.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: point.x, y: point.y })
      await app.send('Input.dispatchMouseEvent', { type: input, x: point.x, y: point.y, button: 'left', clickCount: 1 })
      await app.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: point.x, y: point.y, button: 'left', clickCount: 1 })
    }
    await waitFor(async () => {
      const current = await scrollState()
      return current.anchor === before.anchor && current.behavior === before.behavior
    }, `${input} releases jump scroll styles`)
    await sleep(200)
    const stopped = await scrollState()
    await sleep(800)
    assert.ok(Math.abs((await scrollState()).top - stopped.top) < 2, `${input}: no delayed jump pulling the viewport back`)
  }
  assert.equal(await app.evaluate(`!!document.querySelector('.tab-close.dirty')`), false)
  console.log('PASS outline: folded, image-dense long document; 680/520px heights; rapid jumps; native wheel/click cancellation; no dirty changes')
} finally {
  await stopBuiltElectron(app)
}
