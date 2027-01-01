import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { launchBuiltElectron, stopBuiltElectron, enableHiddenFrames } from './lib/electron-test-app.mjs'
import { sleep } from './lib/cdp.mjs'
import { pm, waitFor } from './lib/multi-window.mjs'

const root = await mkdtemp(join(tmpdir(), 'qtext-table-idle-writes-'))
const file = join(root, 'tables.md')
const original = '# Table scroll fixture\n\n' + Array.from({ length: 30 }, (_, i) =>
  `## Section ${i}\n\n${'Body paragraph. '.repeat(30)}\n\n| A | B |\n| --- | --- |\n| left ${i} | right |\n\n`
).join('')
await writeFile(file, original)
const app = await launchBuiltElectron({ profileDir: join(root, 'profile'), port: 29400 + process.pid % 90, appArgs: [file] })
try {
  await enableHiddenFrames(app)
  await waitFor(() => app.evaluate(`(${pm})?.querySelectorAll('.milkdown-table-block').length === 30`), 'table fixture mounted')
  console.log('fixture tables', await app.evaluate(`({ all: (${pm}).querySelectorAll('table').length, blocks: (${pm}).querySelectorAll('.milkdown-table-block').length })`))
  await sleep(600)
  const point = await app.evaluate(`(() => {
    const editor = ${pm}, host = editor.closest('.editor-scroll'), box = host.getBoundingClientRect()
    const p = window.__tableIdleProbe = { menuWrites: 0, scrolls: 0 }
    p.observer = new MutationObserver(records => {
      for (const r of records) if (r.target.matches('.button-group') && r.attributeName === 'class') p.menuWrites++
    })
    p.observer.observe(editor, { subtree: true, attributes: true, attributeFilter: ['class'] })
    host.addEventListener('scroll', () => p.scrolls++, { passive: true })
    return { x: box.right - 45, y: box.top + box.height / 2, top: host.scrollTop }
  })()`)
  // Keep the pointer in the outer writing gutter, not over a table control.
  await app.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: point.x, y: point.y })
  for (let i = 0; i < 35; i++) {
    await app.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: point.x, y: point.y, deltaX: 0, deltaY: 170 })
    await sleep(30)
  }
  await sleep(300)
  const result = await app.evaluate(`(() => {
    const p = window.__tableIdleProbe; p.observer.disconnect()
    const editor = ${pm}
    return { menuWrites: p.menuWrites, scrolls: p.scrolls, top: editor.closest('.editor-scroll').scrollTop,
      dirty: !!document.querySelector('.tab.active .tab-close.dirty') }
  })()`)
  console.log('idle table menu mutations', JSON.stringify(result))
  assert.ok(result.top > point.top + 3000 && result.scrolls >= 20, 'native wheel must really scroll the rich document')
  assert.equal(result.menuWrites, 0, 'already hidden table menus must not rewrite their class on every layout pass')
  assert.equal(result.dirty, false)
  assert.equal(await readFile(file, 'utf8'), original)
  console.log('PASS hidden table menus do not repeatedly mutate attributes while scrolling')
} finally {
  await stopBuiltElectron(app)
}
