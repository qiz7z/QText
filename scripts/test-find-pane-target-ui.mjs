import assert from 'node:assert/strict'
import { mkdtemp, writeFile, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { launchBuiltElectron, enableHiddenFrames, stopBuiltElectron } from './lib/electron-test-app.mjs'
import { waitFor } from './lib/multi-window.mjs'
import { typeTextLikeUser, pressKey, MOD_MODIFIER } from './lib/human-input.mjs'
import { sleep } from './lib/cdp.mjs'

const root = await mkdtemp(join(tmpdir(), 'qtext-find-target-'))
for (const [leftExt, rightExt, leftSource] of [['md', 'md'], ['txt', 'txt'], ['md', 'txt'], ['txt', 'md'], ['md', 'md', true], ['md', 'txt', true]]) {
  const name = leftExt + '-' + rightExt + (leftSource ? '-source' : '')
  const left = join(root, 'left-' + name + '.' + leftExt)
  const right = join(root, 'right-' + name + '.' + rightExt)
  await writeFile(left, 'Left needle\n')
  await writeFile(right, 'Right needle needle\n')
  const app = await launchBuiltElectron({ profileDir: join(root, name), port: 29400 + process.pid % 80, appArgs: ['--tabs', '--lang=zh-CN', left, right] })
  const { evaluate, send } = app
  const wait = (expression, label = expression) => waitFor(() => evaluate(`Boolean(${expression})`), label)
  const click = async (selector, button = 'left') => {
    const point = await evaluate(`(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + Math.min(r.height / 2, 12) } })()`)
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, ...point, button, clickCount: 1 })
    await sleep(150)
  }
  const editor = (side, ext) => ext === 'txt' ? `.hm-pane-${side}.source-editor` : `.hm-pane-${side} .ProseMirror p`
  try {
    await enableHiddenFrames(app)
    await wait(`[...document.querySelectorAll('.tab-title')].some(n => n.textContent === ${JSON.stringify('right-' + name + '.' + rightExt)})`)
    await evaluate(`[...document.querySelectorAll('.tab')].find(n => n.textContent.includes(${JSON.stringify('left-' + name + '.' + leftExt)})).click()`)
    await click('.tab[title$="' + 'right-' + name + '.' + rightExt + '"]', 'right')
    await wait(`document.querySelector('.tab-menu-item')`)
    await evaluate(`[...document.querySelectorAll('.tab-menu-item')].find(n => /分屏/.test(n.textContent)).click()`)
    await wait(`document.querySelector(${JSON.stringify(editor('right', rightExt))}) && document.querySelector(${JSON.stringify(editor('left', leftExt))})`)
    if (leftSource) {
      await click(editor('left', leftExt))
      await evaluate(`[...document.querySelectorAll('.status-btn')].find(n => /源码|Source/.test(n.title || n.textContent)).click()`)
      await wait(`document.querySelector('textarea.source-editor.hm-pane-left')`)
    }
    await click(editor('right', rightExt))
    await pressKey(send, { key: 'f', modifiers: MOD_MODIFIER })
    await wait(`document.querySelector('.findbar input')`)
    await evaluate(`document.querySelector('.findbar input').focus()`)
    await typeTextLikeUser(send, 'needle')
    await wait(`document.querySelector('.findbar-count')?.textContent === '1/2'`, name + ': right pane must own both matches')
    await evaluate(`document.querySelector('.findbar-row:nth-child(2) input').focus()`)
    await typeTextLikeUser(send, 'found')
    await pressKey(send, { key: 'Enter', modifiers: 8 })
    await wait(`document.querySelector('.findbar-count')?.textContent === '0/0'`)
    await wait(`document.querySelector('.hm-save-fab')`)
    await evaluate(`document.querySelector('.hm-save-fab').click()`)
    await waitFor(async () => await readFile(right, 'utf8') === 'Right found found\n', name + ': save right only')
    assert.equal(await readFile(left, 'utf8'), 'Left needle\n')
    await click(editor('left', leftSource ? 'txt' : leftExt))
    await wait(`document.querySelector('.findbar-count')?.textContent === '1/1'`, name + ': open find follows left focus')
    await evaluate(`document.querySelector('.findbar-row:nth-child(2) input').focus()`)
    await pressKey(send, { key: 'Enter' })
    await wait(`document.querySelector('.findbar-count')?.textContent === '0/0'`)
    await wait(`document.querySelector('.hm-save-fab')`)
    await evaluate(`document.querySelector('.hm-save-fab').click()`)
    await waitFor(async () => await readFile(left, 'utf8') === 'Left found\n', name + ': save left only')
    assert.equal(await readFile(right, 'utf8'), 'Right found found\n')
    console.log('PASS', name, 'find/replace follows focused pane; other document untouched; exact save')
  } finally {
    await stopBuiltElectron(app)
  }
}
