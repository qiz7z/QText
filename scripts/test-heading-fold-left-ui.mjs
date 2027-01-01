import assert from 'node:assert/strict'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { launchBuiltElectron, enableHiddenFrames, stopBuiltElectron } from './lib/electron-test-app.mjs'
import { waitFor, pm } from './lib/multi-window.mjs'
import { sleep } from './lib/cdp.mjs'

const root = await mkdtemp(join(tmpdir(), 'qtext-fold-left-'))
const file = join(root, 'titles.md')
const headings = Array.from({ length: 6 }, (_, i) => '#'.repeat(i + 1) + ' ' + '标题'.repeat(i ? 1 : 18) + '\n\n正文')
await writeFile(file, headings.join('\n\n'))
const app = await launchBuiltElectron({ profileDir: join(root, 'profile'), port: 26700 + process.pid % 100, appArgs: [file] })
try {
  await enableHiddenFrames(app)
  await waitFor(() => app.evaluate(`!!(${pm})?.querySelector('h6')`), 'all headings')
  for (let i = 1; i <= 6; i++) {
    const h = `(${pm}).querySelector('h${i}')`
    await app.evaluate(`${h}.scrollIntoView({ block: 'center' })`)
    await sleep(350)
    const measure = () => app.evaluate(`(() => {
      const r = document.createRange()
      r.selectNodeContents(${h})
      const rects = r.getClientRects()
      return { left: ${h}.getBoundingClientRect().left, y: rects[0].top + rects[0].height / 2, lines: rects.length }
    })()`)
    let { left, y, lines } = await measure()
    if (i === 1) assert.ok(lines > 1)
    const mouse = (type, dx) => app.send('Input.dispatchMouseEvent', { type, x: left + dx, y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1 })
    for (const dx of [6, 1, -1, -11]) {
      await mouse('mouseMoved', dx)
      await sleep(90)
    }
    for (const folded of [true, false]) {
      await sleep(200)
      const point = await measure()
      left = point.left
      y = point.y
      const button = await app.evaluate(`(() => {
        const b = document.elementFromPoint(${left - 11}, ${y})?.closest('.hm-fold-toggle')
        const r = b?.getBoundingClientRect()
        return b && { right: r.right, y: r.top + r.height / 2 }
      })()`)
      assert.ok(button && Math.abs(button.right - left) < 2 && Math.abs(button.y - y) < 2, `H${i}: ${JSON.stringify({ button, left, y })}`)
      await mouse('mousePressed', -11)
      await mouse('mouseReleased', -11)
      await waitFor(() => app.evaluate(`${h}.classList.contains('hm-heading-folded') === ${folded}`), `H${i} folded=${folded}`)
    }
  }
  assert.equal(await app.evaluate(`!!document.querySelector('.tab-close.dirty')`), false)
  console.log('PASS H1–H6 first-line left toggle, hover, fold and unfold, clean tab')
} finally {
  await stopBuiltElectron(app)
}
