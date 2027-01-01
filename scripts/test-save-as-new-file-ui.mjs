import assert from 'node:assert/strict'
import { mkdtemp, readFile, access } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { launchWindows, ready, waitFor, pm } from './lib/multi-window.mjs'
import { enableHiddenFrames, stopBuiltElectron } from './lib/electron-test-app.mjs'
import { typeTextLikeUser } from './lib/human-input.mjs'

const root = await mkdtemp(join(tmpdir(), 'qtext-first-save-'))
const target = join(root, 'new-document.md')
const app = await launchWindows(join(root, 'profile'), [])
try {
  await enableHiddenFrames(app)
  await ready(app)
  await app.evaluate(`(() => { globalThis.__firstSavePreviousEditor = (${pm}); return true })()`)
  await app.mainEval(`require('electron').BrowserWindow.getAllWindows()[0].webContents.send('menu','new'); true`)
  // The previous onboarding editor can still be mounted while React handles
  // the menu IPC. Do not type until the new scratch editor owns the input.
  await waitFor(() => app.evaluate(`(() => {
    const editor = (${pm})
    return editor && editor !== globalThis.__firstSavePreviousEditor &&
      globalThis.__hmSourceReprintHarness?.view()?.dom === editor
  })()`), 'new scratch editor mounted')
  await app.evaluate(`(${pm}).focus()`)
  await typeTextLikeUser((...args) => app.send(...args), 'First save')
  assert.match(await app.evaluate(`(${pm}).textContent`), /First save/, 'typed into the actual scratch editor')
  await assert.rejects(access(target))
  await app.mainEval(`require('electron').dialog.showSaveDialog = async () => ({filePath:${JSON.stringify(target)},canceled:false}); true`)
  await app.mainEval(`require('electron').BrowserWindow.getAllWindows()[0].webContents.send('menu','save'); true`)
  await waitFor(() => app.evaluate(`document.querySelector('.tab.active .tab-title')?.textContent === 'new-document.md' && !document.querySelector('.tab.active .tab-close.dirty')`), 'first save succeeded')
  assert.match(await readFile(target, 'utf8'), /First save/)
  console.log('PASS first Save As: nonexistent file, real grant and write IPC, saved bytes and clean tab')
} finally {
  await stopBuiltElectron(app)
}
