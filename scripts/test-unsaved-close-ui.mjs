import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { launchWindows, waitFor, pm, titles, ready } from './lib/multi-window.mjs'
import { enableHiddenFrames, stopBuiltElectron } from './lib/electron-test-app.mjs'
import { pressKey, typeTextLikeUser } from './lib/human-input.mjs'
import { sleep } from './lib/cdp.mjs'

const root = await mkdtemp(join(tmpdir(), 'qtext-close-'))
const file = join(root, 'draft.md')
await writeFile(file, 'body\n')
const app = await launchWindows(join(root, 'profile'), ['--tabs', file])
const send = (...args) => app.send(...args)
const dialog = `document.querySelector('.hm-close-prompt[open]')`
const close = async (window = false) => {
  await app.evaluate(window ? 'window.api.windowClose()' : `document.querySelector('.tab.active .tab-close').click()`)
  await waitFor(() => app.evaluate(`!!${dialog}`), 'unsaved prompt')
}
const choose = async (action) => {
  await app.evaluate(`${dialog}.querySelector('[data-action=${action}]').click()`)
  await waitFor(() => app.evaluate(`!${dialog}`), 'dismiss prompt')
  await sleep(1100)
}
const type = async (text) => {
  await ready(app)
  await app.evaluate(`(${pm}).focus()`)
  await typeTextLikeUser(send, text)
}
try {
  await enableHiddenFrames(app)
  await waitFor(() => app.evaluate(`document.querySelector('.tab.active .tab-title')?.textContent === 'draft.md'`), 'file active')
  await type('X')
  await close()
  assert.deepEqual(await app.evaluate(`[...${dialog}.querySelectorAll('li')].map(n => n.textContent)`), ['draft.md'])
  await pressKey(send, { key: 'Escape' })
  await waitFor(() => app.evaluate(`!${dialog}`), 'Escape cancels')
  await close(true)
  await choose('cancel')
  await app.evaluate('window.api.setCloseToTray(true)')
  await close(true)
  assert.match(await app.evaluate(`${dialog}.textContent`), /托盘|tray/i)
  await choose('cancel')
  await app.evaluate('window.api.setCloseToTray(false)')
  assert.equal(await readFile(file, 'utf8'), 'body\n')
  await close()
  await choose('save')
  await waitFor(async () => !(await titles(app)).includes('draft.md'), 'saved tab closes')
  assert.match(await readFile(file, 'utf8'), /X/)
  await app.mainEval(`require('electron').BrowserWindow.getAllWindows()[0].webContents.send('menu', 'new')`)
  await waitFor(async () => (await titles(app)).length === 1, 'new scratch tab')
  await sleep(500)
  await type('Y')
  await app.mainEval(`require('electron').dialog.showSaveDialog = async () => { globalThis.saveCancelled = true; return { canceled: true } }; true`)
  await close()
  await choose('save')
  assert.ok(await app.evaluate(`(${pm}).textContent.includes('Y')`))
  assert.equal(await app.mainEval('globalThis.saveCancelled'), true)
  await app.mainEval(`require('electron').dialog.showSaveDialog = async () => { globalThis.saveFailedPath = true; return { filePath: ${JSON.stringify(root)} } }; true`)
  await close()
  await choose('save')
  assert.ok(await app.evaluate(`(${pm}).textContent.includes('Y')`))
  assert.equal(await app.mainEval('globalThis.saveFailedPath'), true)
  await close()
  await choose('discard')
  assert.equal(await app.evaluate(`!!document.querySelector('.tab-close.dirty')`), false)
  console.log('PASS unsaved: tab and window cancel, save and close, cancelled Save As, failed write, discard')
} finally {
  await stopBuiltElectron(app)
}
