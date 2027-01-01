// A cold document can have a model NodeSelection but no browser range (e.g.
// front matter). The first drag must anchor at the press, not its first move.
import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { enableHiddenFrames, launchBuiltElectron, stopBuiltElectron } from './lib/electron-test-app.mjs'
import { sleep } from './lib/cdp.mjs'
import { pm, waitFor } from './lib/multi-window.mjs'

const root = await mkdtemp(join(tmpdir(), 'qtext-cold-drag-'))
const source = '---\ntitle: 初始选区\n---\n\n# 今天天气\n\n我们去公园[散步](https://example.com)。\n\n结尾段。\n'
const file = join(root, 'cold.md')
await writeFile(file, source)
const scenarios = [
  { name: 'cold forward', from: 0, to: 5 },
  { name: 'cold backward', from: 5, to: 0 },
  { name: 'lost browser range, unfocused', from: 0, to: 5, reset: true },
  { name: 'lost browser range, focused', from: 0, to: 5, reset: true, focused: true }
]
for (const scenario of scenarios) {
  const app = await launchBuiltElectron({ profileDir: join(root, scenario.name.replaceAll(' ', '-')), port: 28300 + process.pid % 80, appArgs: [file] })
  try {
    await enableHiddenFrames(app)
    await waitFor(() => app.evaluate(`Boolean((${pm})?.querySelector('p a')) && Boolean(globalThis.__hmSourceReprintHarness)`), 'cold document')
    if (scenario.reset) await app.evaluate(`(() => {
      const view = globalThis.__hmSourceReprintHarness.view()
      const p = view.dom.querySelector('p')
      const range = document.createRange(); range.setStart(p.firstChild, 2); range.setEnd(p.firstChild, 4)
      view.focus(); const selected = getSelection(); selected.removeAllRanges(); selected.addRange(range)
    })()`)
    if (scenario.reset) {
      await sleep(150)
      await app.evaluate(`(() => {
        if (!${Boolean(scenario.focused)}) document.activeElement.blur()
        getSelection().removeAllRanges()
      })()`)
    }
    const before = await app.evaluate(`({ empty: globalThis.__hmSourceReprintHarness.view().state.selection.empty, ranges: getSelection().rangeCount })`)
    assert.equal(before.empty, false, scenario.name + ': reproduction needs a nonempty model selection')
    assert.equal(before.ranges, 0, scenario.name + ': reproduction needs no browser range')
    // Same caret boundary and 8-step mouse protocol as the original statistics
    // regression. Do not pre-focus, programmatically select, or move the edge.
    const points = await app.evaluate(`(() => {
      const p = (${pm}).querySelector('p'); p.scrollIntoView({ block: 'center' })
      return [${scenario.from}, ${scenario.to}].map(at => {
        const r = document.createRange(); r.setStart(p.firstChild, at); r.collapse(true)
        const b = r.getBoundingClientRect(); return { x: b.x, y: b.y + b.height / 2 }
      })
    })()`)
    const [from, to] = points
    const mouse = (type, point, extra = {}) => app.send('Input.dispatchMouseEvent', { type, ...point, button: 'left', ...extra })
    await mouse('mouseMoved', from, { button: 'none' })
    await mouse('mousePressed', from, { clickCount: 1 })
    for (let i = 1; i <= 8; i++) {
      await mouse('mouseMoved', { x: from.x + (to.x - from.x) * i / 8, y: from.y }, { buttons: 1 })
      await sleep(20)
    }
    await mouse('mouseReleased', to, { clickCount: 1 })
    const selected = await app.evaluate('getSelection().toString()')
    assert.equal(selected, '我们去公园', scenario.name + ': the press position must remain the anchor')
    await waitFor(() => app.evaluate(`document.querySelector('.hm-stats .status-btn')?.textContent.trim() === '5 / 16 字符'`), scenario.name + ': selected / total')
    assert.equal(await app.evaluate(`Boolean(document.querySelector('.tab.active .tab-close.dirty'))`), false, 'selection must not dirty the document')
    assert.equal(await app.evaluate('globalThis.__hmSourceReprintHarness.liveSource()'), source, 'selection must not change source')
    assert.equal(await readFile(file, 'utf8'), source, 'selection must not write the file')
    console.log('PASS', scenario.name, selected)
  } finally {
    await stopBuiltElectron(app, { removeProfile: true })
  }
}
