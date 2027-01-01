import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { enableHiddenFrames, launchBuiltElectron, stopBuiltElectron } from './lib/electron-test-app.mjs'
import { sleep } from './lib/cdp.mjs'
import { waitFor, pm } from './lib/multi-window.mjs'

const root = await mkdtemp(join(tmpdir(), 'qtext-table-resize-noop-'))
const file = join(root, 'table.md')
const source = 'before table\n\n| Key | Value |\n| --- | --- |\n| alpha | keep-a |\n| beta | keep-b |\n\nafter table\n'
await writeFile(file, source)
const app = await launchBuiltElectron({ profileDir: join(root, 'profile'), port: 28000 + process.pid % 150, appArgs: [file] })
const snapshot = () => app.evaluate(`(() => {
  const table = (${pm}).querySelector('table.children')
  return {
    colwidths: [...table.querySelectorAll('td,th')].map(n => n.getAttribute('data-colwidth')),
    colgroup: !!table.querySelector('colgroup.hm-column-widths'),
    width: table.style.width, minWidth: table.style.minWidth,
    manual: table.dataset.hmColumnWidths || '',
    saveVisible: !!document.querySelector('.hm-save-fab'),
    guides: document.querySelectorAll('.hm-column-resize-guide').length,
    resizing: document.body.classList.contains('hm-table-resizing')
  }
})()`)
const targetPoint = () => app.evaluate(`(() => {
  const cell = (${pm}).querySelectorAll('tr')[1].querySelector('td')
  const r = cell.getBoundingClientRect()
  return { x: r.right - 2, y: (r.top + r.bottom) / 2 }
})()`)
const gesture = async (deltas) => {
  const p = await targetPoint()
  await app.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...p })
  await app.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...p, button: 'left', buttons: 1, clickCount: 1 })
  await sleep(300)
  assert.equal(await app.evaluate("document.body.classList.contains('hm-table-resizing')"), true, 'hold activates preview')
  let last = 0
  for (const delta of deltas) {
    last = delta
    await app.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x + delta, y: p.y, buttons: 1, button: 'left' })
    await sleep(40)
  }
  await app.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: p.x + last, y: p.y, button: 'left', buttons: 0, clickCount: 1 })
  await sleep(700)
}
try {
  await enableHiddenFrames(app)
  await waitFor(() => app.evaluate(`(${pm})?.querySelectorAll('table tr').length === 3`), 'table mounted')
  await sleep(1000)
  const authored = await snapshot()
  assert.equal(authored.colgroup, false)
  assert.equal(authored.colwidths.every(n => n === null), true)
  await gesture([])
  assert.deepEqual(await snapshot(), authored, 'hold without movement preserves content-sized table and dirty state')
  await gesture([60, 0])
  assert.deepEqual(await snapshot(), authored, 'drag away and return restores content-sized table')
  await gesture([64])
  const resized = await snapshot()
  assert.equal(resized.colgroup, true)
  assert.equal(resized.colwidths.some(Boolean), true)
  await gesture([])
  assert.deepEqual(await snapshot(), resized, 'no-op hold preserves existing manual widths')
  await gesture([50, 0])
  assert.deepEqual(await snapshot(), resized, 'return drag preserves existing manual widths')
  await app.evaluate(`(() => {
    const b = [...document.querySelectorAll('.status-btn')].find(n => n.offsetParent && /源码|Source/.test(n.title || n.textContent))
    if(!b) throw Error('source button missing')
    b.click()
  })()`)
  assert.equal(await waitFor(() => app.evaluate("[...document.querySelectorAll('textarea.source-editor')].find(n => n.offsetParent)?.value"), 'source visible'), source)
  assert.equal(await readFile(file, 'utf8'), source)
  assert.equal(await app.evaluate("[...document.querySelectorAll('.hm-toast-msg')].some(n=>/不一致|暂停|Save paused/.test(n.textContent))"), false)
  console.log('table resize no-op UI: PASS (hold / return-drag on automatic and manual widths, no false dirty, source and disk exact)')
} finally {
  await stopBuiltElectron(app, { removeProfile: true })
}
