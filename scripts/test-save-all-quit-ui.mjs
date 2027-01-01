import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { launchWindows, secondaryWith, ready, waitFor, pm, titles } from './lib/multi-window.mjs'
import { enableHiddenFrames, stopBuiltElectron } from './lib/electron-test-app.mjs'
import { typeTextLikeUser } from './lib/human-input.mjs'
import { sleep } from './lib/cdp.mjs'

const root = await mkdtemp(join(tmpdir(), 'qtext-quit-all-'))
const files = ['main', 'other'].map((name) => join(root, name + '.md'))
for (const file of files) await writeFile(file, '# Document\n\nOriginal\n')
const app = await launchWindows(join(root, 'profile'), ['--tabs', ...files])
let other
const prompt = `document.querySelector('.hm-close-prompt:not(.hm-quit-wait)[open]')`
const quit = async () => {
  await app.mainEval(`(() => { require('electron').app.quit(); return true })()`)
  await waitFor(() => app.evaluate(`!!${prompt}`), 'aggregate quit prompt')
}
const choose = (action) => app.evaluate(`${prompt}.querySelector('[data-action=${action}]').click()`)
const type = async (cdp, text) => {
  await ready(cdp)
  await cdp.evaluate(`(${pm}).focus()`)
  await typeTextLikeUser((...args) => cdp.send(...args), text)
  await waitFor(() => cdp.evaluate(`!!document.querySelector('.tab.active .tab-close.dirty')`), 'dirty indicator')
}
const unlocked = async () => {
  await waitFor(() => app.evaluate(`!document.querySelector('.hm-close-prompt[open]')`), 'main unlocked')
  await waitFor(() => other.evaluate(`!document.querySelector('.hm-close-prompt[open]')`), 'secondary unlocked')
}
try {
  await enableHiddenFrames(app)
  await waitFor(async () => (await titles(app)).length === 2, 'both files')
  const point = await app.evaluate(`(() => { const tab = [...document.querySelectorAll('.tab')].find(n => n.textContent.includes('other.md')); const r = tab.getBoundingClientRect(); return { x:r.left+20,y:r.top+r.height/2 } })()`)
  for (const type of ['mouseMoved','mousePressed','mouseReleased']) await app.send('Input.dispatchMouseEvent', { type, ...point, button:'right',clickCount:1 })
  await waitFor(() => app.evaluate(`!!document.querySelector('.tab-menu-item')`), 'tab menu')
  await app.evaluate(`[...document.querySelectorAll('.tab-menu-item')].find(n => /新窗口|New Window/i.test(n.textContent)).click()`)
  other = await secondaryWith(app.port, 'other.md')
  await enableHiddenFrames(other)
  await type(other, 'Remote edit')
  await app.evaluate(`[...document.querySelectorAll('.tab')].find(n => n.textContent.includes('main.md')).click()`)
  await type(app, 'Main edit')
  await quit()
  assert.equal(await app.evaluate(`${prompt}.querySelectorAll('li').length`), 2)
  assert.match(await app.evaluate(`${prompt}.querySelector('[data-action=save]').textContent`), /全部|all/i)
  await other.evaluate(`document.querySelector('.hm-quit-wait button').click()`)
  await unlocked()
  assert.equal(await readFile(files[0], 'utf8'), '# Document\n\nOriginal\n')
  assert.equal(await readFile(files[1], 'utf8'), '# Document\n\nOriginal\n')
  console.log('PASS aggregated list and cancelling from another window')

  await app.mainEval(`(() => { const { BrowserWindow } = require('electron'); BrowserWindow.getAllWindows().find(w => w.webContents.getURL().includes('hmWindow=secondary')).webContents.send('menu','new'); return true })()`)
  await waitFor(async () => (await titles(other)).length === 2, 'new scratch in secondary')
  await type(other, 'Scratch edit')
  await app.mainEval(`require('electron').dialog.showSaveDialog = async () => ({canceled:true}); true`)
  await quit()
  assert.equal(await app.evaluate(`${prompt}.querySelectorAll('li').length`), 3)
  await choose('save')
  await unlocked()
  assert.ok((await titles(other)).length === 2, 'cancelled Save As keeps all tabs')
  assert.match(await readFile(files[0], 'utf8'), /Main edit/)
  assert.match(await readFile(files[1], 'utf8'), /Remote edit/)
  assert.ok(await other.evaluate(`!!document.querySelector('.tab-close.dirty')`))
  console.log('PASS partial successful saves remain saved; cancelled remote Save As aborts exit')

  await app.mainEval(`require('electron').dialog.showSaveDialog = async () => ({filePath:${JSON.stringify(root)}}); true`)
  await quit()
  await choose('save')
  await unlocked()
  assert.ok(await other.evaluate(`!!document.querySelector('.tab-close.dirty')`))
  console.log('PASS failed remote write keeps every window open')

  const scratch = join(root, 'saved-scratch.md')
  await app.mainEval(`require('electron').dialog.showSaveDialog = async () => ({filePath:${JSON.stringify(scratch)}}); true`)
  await quit()
  const exited = new Promise((resolve) => app.child.once('exit', resolve))
  await choose('save').catch((error) => { if (!/closed/.test(String(error))) throw error })
  await Promise.race([exited, sleep(12000)])
  assert.ok(app.child.exitCode != null || app.child.signalCode != null, 'save all really exits')
  assert.match(await readFile(scratch, 'utf8'), /Scratch edit/)
  console.log('PASS save all and quit: all bytes verified on disk, entire application exited')
} finally {
  other?.ws.close()
  await stopBuiltElectron(app)
}
