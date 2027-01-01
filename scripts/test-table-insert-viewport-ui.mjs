// Tall/wide tables: insertion controls remain clickable when their original
// header/gutter is clipped, without changing the logical insertion boundary.
import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { enableHiddenFrames, launchBuiltElectron, stopBuiltElectron } from './lib/electron-test-app.mjs'
import { sleep } from './lib/cdp.mjs'
import { pm, waitFor } from './lib/multi-window.mjs'

const root = await mkdtemp(join(tmpdir(), 'qtext-table-insert-viewport-'))
const file = join(root, 'table.md')
const columns = 14
const line = (cells) => `| ${cells.join(' | ')} |`
await writeFile(file, [
  '# Table controls', '',
  line(Array.from({ length: columns }, (_, i) => `Header-${i}-wide`)),
  line(Array(columns).fill('---')),
  ...Array.from({ length: 28 }, (_, r) => line(Array.from({ length: columns }, (_, c) => `row-${r}-column-${c}-text`))),
  '', 'After table.', ''
].join('\n'))
const port = 28800 + process.pid % 80
let app
const launch = async (name) => {
  const next = await launchBuiltElectron({ profileDir: join(root, name), port, appArgs: [file] })
  await enableHiddenFrames(next)
  await waitFor(() => next.evaluate(`(${pm})?.querySelector('table.children th')?.textContent.includes('Header-0-wide')`), 'table mounted')
  await waitFor(() => next.evaluate(`globalThis.__hmSourceReprintHarness?.view()?.dom === (${pm})`), 'active editor harness')
  return next
}
const matrix = () => app.evaluate(`(() => {
  const h = globalThis.__hmSourceReprintHarness
  let table
  (${pm}).pmViewDesc.node.descendants(n => { if (n.type.name === 'table') table = n })
  return table.content.content.map(row => row.content.content.map(cell => cell.textContent))
})()`)
const move = (point) => app.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point })
const clickButton = async (kind, point) => {
  assert.ok(point, `${kind} boundary exists`)
  await move(point)
  await sleep(100)
  const button = await app.evaluate(`(() => {
    const node = (${pm}).closest('.milkdown').querySelector('.hm-table-insert-${kind}')
    const r = node.getBoundingClientRect()
    const viewport = node.closest('.editor-scroll').getBoundingClientRect()
    const x = r.left + r.width / 2, y = r.top + r.height / 2
    return { x, y, show: node.dataset.show, hit: node.contains(document.elementFromPoint(x, y)),
      inside: r.left >= viewport.left && r.right <= viewport.right && r.top >= viewport.top && r.bottom <= viewport.bottom }
  })()`)
  assert.equal(button.show, 'true', `${kind} control shown`)
  assert.equal(button.hit, true, `${kind} control must be hit-testable: ${JSON.stringify(button)}`)
  assert.equal(button.inside, true, `${kind} control inside editor viewport`)
  await move({ x: button.x, y: button.y })
  for (const type of ['mousePressed', 'mouseReleased']) {
    await app.send('Input.dispatchMouseEvent', { type, x: button.x, y: button.y, button: 'left', clickCount: 1 })
  }
  await sleep(750)
}
const position = async (kind, horizontal) => {
  await app.evaluate(`(() => {
    const block = (${pm}).querySelector('.milkdown-table-block')
    block.querySelectorAll('tr')[14].scrollIntoView({ block: 'center' })
    block.querySelector('.table-wrapper').scrollLeft = ${horizontal}
  })()`)
  await sleep(180)
  return app.evaluate(`(() => {
    const block = (${pm}).querySelector('.milkdown-table-block')
    const table = block.querySelector('table.children')
    const v = block.closest('.editor-scroll').getBoundingClientRect()
    const w = block.querySelector('.table-wrapper').getBoundingClientRect()
    const cell = [...table.querySelectorAll('td')].find(n => {
      const r = n.getBoundingClientRect()
      return r.left > Math.max(v.left, w.left) + 20 && r.left < Math.min(v.right, w.right) - 40 &&
        r.top > v.top + 65 && r.bottom < v.bottom - 35
    })
    if (!cell) return null
    const r = cell.getBoundingClientRect()
    return { x: ${kind === 'col' ? 'r.left + 2' : 'r.left + 25'}, y: ${kind === 'col' ? 'r.top + r.height / 2' : 'r.bottom - 2'},
      index: ${kind === 'col' ? 'cell.cellIndex' : 'cell.parentElement.rowIndex + 1'},
      clippedHeader: table.getBoundingClientRect().top < v.top }
  })()`)
}
try {
  app = await launch('edit')
  for (const [width, height, horizontal] of [[1280, 820, 0], [680, 520, 950]]) {
    await app.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
    await sleep(150)
    for (const kind of ['col', 'row']) {
      const point = await position(kind, horizontal)
      assert.equal(point?.clippedHeader, true, 'exercise a header above the viewport')
      const before = await matrix()
      await clickButton(kind, point)
      const expected = before.map(row => [...row])
      if (kind === 'col') for (const row of expected) row.splice(point.index, 0, '')
      else expected.splice(point.index, 0, Array(before[0].length).fill(''))
      assert.deepEqual(await matrix(), expected, `${width}px: insert ${kind} at the hovered boundary only`)
      const integrity = await app.evaluate(`(() => {
        const h = globalThis.__hmSourceReprintHarness
        return { equivalent: h.equivalentForReprint(h.liveSource(), h.liveDoc()),
          declined: (globalThis.__hmSourceReprintTrace || []).filter(e => e.phase === 'declined') }
      })()`)
      assert.equal(integrity.equivalent, true)
      assert.deepEqual(integrity.declined, [])
    }
    console.log(`PASS ${width}x${height}: clipped header, horizontal offset ${horizontal}, exact row/column insert, source integrity`)
  }
  const expected = await matrix()
  const source = await app.evaluate('globalThis.__hmSourceReprintHarness.liveSource()')
  await app.evaluate("document.querySelector('.hm-save-fab')?.click()")
  await waitFor(async () => await readFile(file, 'utf8') === source, 'exact table save')
  await stopBuiltElectron(app, { removeProfile: true })
  app = await launch('reopen')
  assert.deepEqual(await matrix(), expected, 'cold reopen preserves inserted boundaries')
  console.log('PASS exact save and cold reopen')
} finally {
  if (app) await stopBuiltElectron(app, { removeProfile: true })
}
