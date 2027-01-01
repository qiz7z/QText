import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { launchBuiltElectron, stopBuiltElectron, enableHiddenFrames } from './lib/electron-test-app.mjs'
import { sleep } from './lib/cdp.mjs'
import { pm, waitFor } from './lib/multi-window.mjs'

const root = await mkdtemp(join(tmpdir(), 'qtext-gap-idle-writes-'))
const file = join(root, 'scroll.md')
const original = '# Scroll fixture\n\n' + Array.from({ length: 180 }, (_, i) =>
  `## Section ${i}\n\n${'Body paragraph with ordinary visible text. '.repeat(8)}\n\n`
).join('')
await writeFile(file, original)
const app = await launchBuiltElectron({ profileDir: join(root, 'profile'), port: 29300 + process.pid % 90, appArgs: [file] })
try {
  await enableHiddenFrames(app)
  await waitFor(() => app.evaluate(`(${pm})?.querySelectorAll('h2').length === 180`), 'fixture mounted')
  await sleep(600)
  const point = await app.evaluate(`(() => {
    const editor = ${pm}, host = editor.closest('.editor-scroll')
    const box = host.getBoundingClientRect()
    const p = window.__gapIdleProbe = { rootWrites: 0, hintWrites: 0 }
    p.observer = new MutationObserver(records => {
      for (const record of records) {
        if (record.target === editor && record.attributeName === 'class') p.rootWrites++
        if (record.target.matches?.('.hm-block-gap-line') && record.attributeName === 'data-show') p.hintWrites++
      }
    })
    p.observer.observe(editor, { attributes: true, attributeFilter: ['class'] })
    p.observer.observe(editor.parentElement.querySelector('.hm-block-gap-line'), { attributes: true, attributeFilter: ['data-show'] })
    return { x: box.left + box.width / 2, y: box.top + box.height / 2, top: host.scrollTop }
  })()`)
  await app.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: point.x, y: point.y })
  for (let i = 0; i < 35; i++) {
    await app.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: point.x, y: point.y, deltaX: 0, deltaY: 170 })
    await sleep(30)
  }
  await sleep(300)
  const result = await app.evaluate(`(() => {
    const p = window.__gapIdleProbe; p.observer.disconnect()
    const editor = ${pm}
    return { rootWrites: p.rootWrites, hintWrites: p.hintWrites, top: editor.closest('.editor-scroll').scrollTop,
      gapActive: editor.classList.contains('hm-in-block-gap'), dirty: !!document.querySelector('.tab.active .tab-close.dirty') }
  })()`)
  console.log('idle gap scroll mutations', JSON.stringify(result))
  assert.ok(result.top > point.top + 3000, 'native wheel must actually scroll the rich document')
  assert.equal(result.rootWrites, 0, 'hiding an already hidden hint must not mutate the editor root class')
  assert.equal(result.hintWrites, 0, 'hiding an already hidden hint must not rewrite data-show')
  assert.equal(result.gapActive, false)
  assert.equal(result.dirty, false)
  assert.equal(await readFile(file, 'utf8'), original, 'scrolling must not change saved source')
  console.log('PASS hidden gap controls do not rewrite the editor root or hint state during idle scrolling')
} finally {
  await stopBuiltElectron(app)
}
