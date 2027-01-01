import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { enableHiddenFrames, launchBuiltElectron, stopBuiltElectron } from './lib/electron-test-app.mjs'
import { sleep } from './lib/cdp.mjs'
import { interceptNativeDrag } from './lib/native-drag.mjs'
import { pm, waitFor } from './lib/multi-window.mjs'

const copy = process.argv.includes('--copy')
const modifier = copy ? (process.platform === 'darwin' ? 1 : 2) : 0
const expectedImages = copy ? 2 : 1
const root = await mkdtemp(join(tmpdir(), 'qtext-internal-image-drag-'))
const file = join(root, 'move.md')
const image = '![图](p.svg)'
const source = '# Moving\n\nAlpha **bold** text.\n\n' + image + '\n\nTail.\n'
await writeFile(join(root, 'p.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="60"><rect width="200" height="60" fill="#789"/></svg>')
await writeFile(file, source)
let app
const start = async (profile) => {
  app = await launchBuiltElectron({ profileDir: join(root, profile), port: 28200 + process.pid % 80, appArgs: [file] })
  await enableHiddenFrames(app)
  await waitFor(() => app.evaluate(`Boolean(globalThis.__hmSourceReprintHarness) && (${pm})?.querySelector('img')?.naturalWidth > 0`), 'image ready')
}
const live = () => app.evaluate('globalThis.__hmSourceReprintHarness.liveSource()')
const dragImage = async () => {
  const native = await interceptNativeDrag(app)
  try {
    const [from, to] = await app.evaluate(`(() => {
      const e = ${pm}, img = e.querySelector('img').getBoundingClientRect(), heading = e.querySelector('h1').getBoundingClientRect()
      return [{ x: img.x + img.width / 2, y: img.y + img.height / 3 }, { x: heading.x + 2, y: heading.y + heading.height / 2 }]
    })()`)
    const mouse = (type, point, extra = {}) => app.send('Input.dispatchMouseEvent', { type, ...point, button: 'left', clickCount: 1, modifiers: modifier, ...extra })
    await mouse('mouseMoved', from, { button: 'none', buttons: 0 })
    await mouse('mousePressed', from, { buttons: 1 })
    for (let i = 1; i <= 10; i++) {
      await mouse('mouseMoved', { x: from.x + (to.x - from.x) * i / 10, y: from.y + (to.y - from.y) * i / 10 }, { buttons: 1 })
      await sleep(16)
    }
    assert.equal(await app.evaluate('Boolean(globalThis.__hmSourceReprintHarness.view().dragging?.slice)'), true, 'real internal ProseMirror drag')
    const payload = await native.dropAt(to, { modifiers: modifier })
    assert.ok(payload.items.some(item => item.mimeType === 'text/html' && item.data.includes('data-pm-slice')), 'use the structural browser payload')
    await mouse('mouseReleased', to, { buttons: 0 })
  } finally {
    await native.dispose()
  }
}
try {
  await start('initial')
  await dragImage()
  await waitFor(() => app.evaluate(`(${pm}).firstElementChild?.classList.contains('milkdown-image-block') || (${pm}).textContent.includes('![图]')`), 'drop completed')
  assert.equal(await app.evaluate(`(${pm}).querySelectorAll('.milkdown-image-block').length`), expectedImages, 'moving/copying must preserve actual image nodes, not literal Markdown')
  const moved = image + '\n\n' + (copy ? source : '# Moving\n\nAlpha **bold** text.\n\nTail.\n')
  await waitFor(async () => (await live()) === moved, 'move keeps image source and other authored bytes')
  await app.evaluate("document.querySelector('.hm-save-fab').click()")
  await waitFor(async () => (await readFile(file, 'utf8')) === moved, 'save moved image')
  assert.equal(await app.evaluate(`Boolean(document.querySelector('.tab.active .tab-close.dirty'))`), false, 'saved move is clean')
  await stopBuiltElectron(app, { removeProfile: true }); app = null
  await start('reopen')
  assert.equal(await live(), moved, 'full reopen retains exact source')
  assert.equal(await app.evaluate(`(${pm}).querySelectorAll('.milkdown-image-block').length`), expectedImages, 'reopened images still render')
  console.log('PASS internal image ' + (copy ? 'copy' : 'move') + ': native payload, structured nodes, exact source, save and full reopen')
} finally {
  if (app) await stopBuiltElectron(app, { removeProfile: true })
}
