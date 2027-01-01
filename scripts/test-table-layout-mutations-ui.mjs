import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { enableHiddenFrames, launchBuiltElectron, stopBuiltElectron } from './lib/electron-test-app.mjs'
import { sleep } from './lib/cdp.mjs'
import { waitFor, pm } from './lib/multi-window.mjs'

const root = await mkdtemp(join(tmpdir(), 'qtext-table-layout-mutations-'))
const file = join(root, 'table.md')
const source = 'before table\n\n| Key | Value |\n| --- | --- |\n| alpha | keep-a |\n| beta | keep-b |\n\nafter table\n'
await writeFile(file, source)
const app = await launchBuiltElectron({ profileDir: join(root, 'profile'), port: 27800 + process.pid % 150, appArgs: [file] })
try {
  await enableHiddenFrames(app)
  await waitFor(() => app.evaluate(`(${pm})?.querySelectorAll('table tr').length === 3`), 'table mounted')
  await sleep(1000)
  // An unrelated widget subtree at the shared host is not editor input and
  // must not make every existing table re-read/recompute its column widths.
  await app.evaluate(`(() => {
    const original = Element.prototype.getAttribute
    window.__tableLayoutProbe = { reads: 0, original }
    Element.prototype.getAttribute = function(name) {
      if(name === 'data-colwidth' && /^(TD|TH)$/.test(this.tagName)) window.__tableLayoutProbe.reads++
      return original.call(this, name)
    }
    const widget = document.createElement('span')
    widget.id = 'qtext-unrelated-widget-probe'; widget.hidden = true
    const host = (${pm}).closest('.editor-host')
    host.appendChild(widget)
  })()`)
  await sleep(400)
  const reads = await app.evaluate('window.__tableLayoutProbe.reads')
  await app.evaluate(`(() => {
    Element.prototype.getAttribute = window.__tableLayoutProbe.original
    document.getElementById('qtext-unrelated-widget-probe').remove()
    delete window.__tableLayoutProbe
  })()`)
  assert.equal(reads, 0, 'unrelated host mutation must not synchronize existing table column widths')

  // Real hold-drag (not a DOM style edit) still persists ProseMirror colwidths.
  const target = await app.evaluate(`(() => {
    const cell = (${pm}).querySelectorAll('tr')[1].querySelector('td')
    const r = cell.getBoundingClientRect()
    return { x: r.right - 2, y: (r.top + r.bottom) / 2, width: r.width }
  })()`)
  await app.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: target.x, y: target.y })
  await app.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: target.x, y: target.y, button: 'left', buttons: 1, clickCount: 1 })
  await sleep(300)
  assert.equal(await app.evaluate("document.body.classList.contains('hm-table-resizing')"), true)
  await app.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: target.x + 64, y: target.y, buttons: 1, button: 'left' })
  await app.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: target.x + 64, y: target.y, button: 'left', buttons: 0, clickCount: 1 })
  await waitFor(() => app.evaluate(`!!(${pm}).querySelector('table[data-hm-column-widths="true"] colgroup.hm-column-widths')`), 'manual column widths applied')
  const width = await app.evaluate(`(${pm}).querySelectorAll('tr')[1].querySelector('td').getBoundingClientRect().width`)
  assert.ok(width >= target.width + 40, `real column resize applied: ${target.width} -> ${width}`)
  await sleep(1100)
  await app.evaluate(`(() => {
    const b = [...document.querySelectorAll('.status-btn')].find(n => n.offsetParent && /源码|Source/.test(n.title || n.textContent))
    if(!b) throw Error('source button missing')
    b.click()
  })()`)
  const raw = await waitFor(() => app.evaluate("[...document.querySelectorAll('textarea.source-editor')].find(n => n.offsetParent)?.value"), 'source visible')
  assert.equal(raw, source, 'column metadata and layout do not rewrite Markdown')
  assert.equal(await readFile(file, 'utf8'), source)
  assert.equal(await app.evaluate("[...document.querySelectorAll('.hm-toast-msg')].some(n=>/不一致|暂停|Save paused/.test(n.textContent))"), false)
  console.log('table layout mutation UI: PASS (zero unrelated column reads, real resize + source + disk intact)')
} finally {
  await stopBuiltElectron(app, { removeProfile: true })
}
