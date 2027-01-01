import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { enableHiddenFrames, launchBuiltElectron, stopBuiltElectron } from './lib/electron-test-app.mjs'
import { sleep } from './lib/cdp.mjs'
import { pm, waitFor } from './lib/multi-window.mjs'
import { pressKey, typeTextLikeUser } from './lib/human-input.mjs'

// Selection counts must reject caret-only / unrelated selection events before
// asking for layout. Count the actual host getter, not wall-clock timing.
const root = await mkdtemp(join(tmpdir(), 'qtext-stats-layout-'))
const file = join(root, 'selection.md')
const original = '# Selection\n\nAlpha beta gamma.\n'
await writeFile(file, original)
const app = await launchBuiltElectron({
  profileDir: join(root, 'profile'), port: 28700 + process.pid % 90,
  appArgs: [file]
})
const label = () => app.evaluate("document.querySelector('.hm-stats .status-btn')?.textContent.trim()")
const assertNoReads = async (reason) => {
  // Explicit select is a real event subscribed by the statistics owner. No
  // typing/layout work is needed for these otherwise idle notifications.
  for (let i = 0; i < 6; i++) {
    await app.evaluate("document.dispatchEvent(new Event('select', { bubbles: true }))")
    await sleep(90)
  }
  const reads = await app.evaluate('({ host: window.__statsHostReads, selection: window.__statsSelectionReads })')
  console.log(reason, JSON.stringify({ host: reads.host.length, selection: reads.selection.length }))
  assert.equal(reads.host.length, 0, reason + ': statistics must not force host layout')
  if (reason !== 'selection outside the document') assert.equal(reads.selection.length, 0, reason + ': statistics must not query a layout-dependent DOM selection')
}
try {
  await enableHiddenFrames(app)
  await waitFor(() => app.evaluate(`(${pm})?.textContent.includes('Alpha beta gamma.')`), 'rich editor')
  await waitFor(async () => (await label())?.includes('26'), 'initial full-document count')
  await app.evaluate(`(() => {
    const editor = ${pm}
    const host = editor.closest('.editor-scroll')
    const native = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetParent').get
    window.__statsHostReads = []
    window.__statsSelectionReads = []
    const rangeCount = Object.getOwnPropertyDescriptor(Selection.prototype, 'rangeCount')
    Object.defineProperty(Selection.prototype, 'rangeCount', {
      configurable: true,
      get() {
        const stack = new Error().stack
        if (/\\bat read\\d* \\(/.test(stack)) window.__statsSelectionReads.push(stack)
        return rangeCount.get.call(this)
      }
    })
    Object.defineProperty(host, 'offsetParent', {
      configurable: true,
      get() { window.__statsHostReads.push(new Error().stack); return native.call(this) }
    })
    const p = editor.querySelector('p')
    const range = document.createRange(); range.selectNodeContents(p); range.collapse(false)
    const selection = getSelection(); selection.removeAllRanges(); selection.addRange(range)
    editor.focus()
  })()`)
  await sleep(250)
  await app.evaluate('window.__statsHostReads = []; window.__statsSelectionReads = []')
  await assertNoReads('collapsed caret')
  await app.evaluate('getSelection().removeAllRanges(); window.__statsHostReads = []; window.__statsSelectionReads = []')
  await assertNoReads('no browser selection')

  // A real selection continues to show selected / total and survives opening
  // the statistics popover; no broad removal of visibility checks.
  await app.evaluate(`(() => {
    const editor = ${pm}, node = editor.querySelector('p').firstChild
    editor.focus()
    const range = document.createRange(); range.setStart(node, 0); range.setEnd(node, 5)
    const selection = getSelection(); selection.removeAllRanges(); selection.addRange(range)
  })()`)
  await waitFor(async () => (await label()) === '5 / 26 字符', 'rich selection count')
  await app.evaluate("document.querySelector('.hm-stats .status-btn').click()")
  assert.equal(await label(), '5 / 26 字符', 'popover preserves selection')
  await app.evaluate("document.querySelector('.hm-stats .status-btn').click()")

  // Keep the document selection but type in another text field. Its own
  // selection must not cause layout/selection work in the document host.
  await app.evaluate(`(() => {
    const input = document.createElement('input'); input.id = 'stats-other-input'
    document.body.appendChild(input); input.focus()
  })()`)
  await typeTextLikeUser((...args) => app.send(...args), 'search')
  await waitFor(async () => (await label()) === '26 字符', 'other input hides selection count')
  await app.evaluate('window.__statsHostReads = []; window.__statsSelectionReads = []')
  await assertNoReads('another input owns focus')
  await app.evaluate("document.getElementById('stats-other-input').remove()")

  await app.evaluate(`(() => {
    const aside = document.createElement('div'); aside.id = 'stats-outside'; aside.textContent = 'Outside text'
    document.body.appendChild(aside)
    const range = document.createRange(); range.selectNodeContents(aside)
    const selection = getSelection(); selection.removeAllRanges(); selection.addRange(range)
  })()`)
  await sleep(150)
  await app.evaluate('window.__statsHostReads = []; window.__statsSelectionReads = []')
  await assertNoReads('selection outside the document')
  await app.evaluate("getSelection().removeAllRanges(); document.getElementById('stats-outside').remove()")

  // A caret-only fast path must not hide the next genuine keyboard selection.
  await app.evaluate(`(() => {
    const editor = ${pm}; editor.focus()
    const range = document.createRange(); range.selectNodeContents(editor.querySelector('p')); range.collapse(true)
    const selection = getSelection(); selection.removeAllRanges(); selection.addRange(range)
  })()`)
  await waitFor(async () => (await label()) === '26 字符', 'rich caret before keyboard selection')
  await pressKey((...args) => app.send(...args), { key: 'ArrowRight', modifiers: 8 })
  await waitFor(async () => (await label()) === '1 / 26 字符', 'keyboard extends caret to selection')
  await pressKey((...args) => app.send(...args), { key: 'ArrowRight', modifiers: 8 })
  await waitFor(async () => (await label()) === '2 / 26 字符', 'keyboard extends selection again')
  await pressKey((...args) => app.send(...args), { key: 'ArrowRight' })
  await waitFor(async () => (await label()) === '26 字符', 'keyboard collapses selection')

  // Exercise the unchanged source path with committed per-character input.
  await app.evaluate("[...document.querySelectorAll('.status-btn')].find(b => /源码|富文本/.test(b.textContent)).click()")
  await waitFor(() => app.evaluate("!!document.querySelector('textarea.source-editor')?.offsetParent"), 'source mode')
  await app.evaluate(`(() => {
    const textarea = document.querySelector('textarea.source-editor')
    textarea.focus(); const at = textarea.value.indexOf('Alpha'); textarea.setSelectionRange(at, at + 5)
  })()`)
  await waitFor(async () => (await label()) === '5 / 26 字符', 'source selection count')
  await app.evaluate("document.querySelector('textarea.source-editor').setSelectionRange(0, 0)")
  await waitFor(async () => (await label()) === '26 字符', 'source collapsed caret')
  assert.equal(await app.evaluate("document.querySelector('.tab.active .tab-close')?.classList.contains('dirty') || false"), false)
  assert.equal(await readFile(file, 'utf8'), original, 'selection and focus never alter disk')
  console.log('PASS statistics skip idle host layout, preserve rich/source selections and popover')
} finally {
  await stopBuiltElectron(app)
}
