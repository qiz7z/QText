// External rich commands must preserve the same dirty/source/save/undo contract
// as typing, even when the user never clicked or typed inside the document.
import assert from 'node:assert/strict'
import { mkdtemp, writeFile, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { launchBuiltElectron, enableHiddenFrames, stopBuiltElectron } from './lib/electron-test-app.mjs'
import { pm, waitFor } from './lib/multi-window.mjs'
import { typeTextLikeUser, pressKey, MOD_MODIFIER } from './lib/human-input.mjs'
import { sleep } from './lib/cdp.mjs'

const root = await mkdtemp(join(tmpdir(), 'qtext-replace-boundaries-'))
const file = join(root, 'structured.md')
const original = '# Replace checks\n\nA **needle** in text.\n\n- needle item\n- unchanged item\n\n| Key | Value |\n| --- | --- |\n| needle | unchanged |\n'
const expected = original.replaceAll('needle', 'fixed')
await writeFile(file, original)
const app = await launchBuiltElectron({ profileDir: join(root, 'profile'), port: 29800 + process.pid % 70, appArgs: [file] })
const send = (...args) => app.send(...args)
const replaceSelector = '.findbar-row:nth-child(2) input'
const focus = (selector) => app.evaluate(`document.querySelector(${JSON.stringify(selector)}).focus()`)
const toggleSource = () => app.evaluate(`[...document.querySelectorAll('.status-btn')].find(n => /源码|Source/.test(n.title || '')).click()`)
const setReplacement = async (text) => {
  await focus(replaceSelector)
  await pressKey(send, { key: 'a', code: 'KeyA', modifiers: MOD_MODIFIER })
  await typeTextLikeUser(send, text)
}
const find = async () => {
  await app.evaluate(`(${pm}).focus()`)
  await pressKey(send, { key: 'f', code: 'KeyF', modifiers: MOD_MODIFIER })
  await waitFor(() => app.evaluate(`!!document.querySelector('.findbar input')`), 'find open')
  await focus('.findbar input')
  await typeTextLikeUser(send, 'needle')
  await waitFor(() => app.evaluate(`document.querySelector('.findbar-count').textContent === '1/3'`), 'body/strong/list/table matches')
}
const closePrompt = async () => {
  await app.evaluate(`document.querySelector('.tab.active .tab-close').click()`)
  await waitFor(() => app.evaluate(`!!document.querySelector('.hm-close-prompt[open]')`), 'immediate replace then close is protected')
}
try {
  await enableHiddenFrames(app)
  await waitFor(() => app.evaluate(`(${pm})?.querySelector('td')?.textContent === 'needle'`), 'structured document ready')
  await find()
  await setReplacement('needle')
  await pressKey(send, { key: 'Enter', modifiers: 8 })
  await sleep(700)
  assert.equal(await app.evaluate(`!!document.querySelector('.status-dot.mod')`), false, 'same-text replacement reconciles to clean')
  assert.equal(await readFile(file, 'utf8'), original)
  await setReplacement('fixed')
  await pressKey(send, { key: 'Enter', modifiers: 8 })
  // Do not await Markdown publication first: closing must already know dirty.
  await closePrompt()
  await app.evaluate(`document.querySelector('.hm-close-prompt [data-action=cancel]').click()`)
  await waitFor(() => app.evaluate(`!document.querySelector('.hm-close-prompt')`), 'cancel keeps the replacement')
  assert.equal(await readFile(file, 'utf8'), original, 'cancelled close does not write')
  await toggleSource()
  await waitFor(() => app.evaluate(`[...document.querySelectorAll('textarea.source-editor')].find(n => n.offsetParent)?.value === ${JSON.stringify(expected)}`), 'source preserves exact untouched Markdown')
  await toggleSource()
  await waitFor(() => app.evaluate(`!!(${pm})?.offsetParent`), 'return to mounted rich editor')
  await focus('.findbar input')
  await pressKey(send, { key: 'Escape' })
  await app.evaluate(`(${pm}).focus()`)
  await pressKey(send, { key: 'z', code: 'KeyZ', modifiers: MOD_MODIFIER })
  await waitFor(() => app.evaluate(`(${pm}).textContent.includes('needle') && !(${pm}).textContent.includes('fixed') && !document.querySelector('.status-dot.mod')`), 'one undo reverts replace-all and returns to clean')
  await find()
  await app.evaluate(`document.querySelector('.hm-reading-btn').click()`)
  await waitFor(() => app.evaluate(`!document.querySelector(${JSON.stringify(replaceSelector)})`), 'reading mode hides replacement controls')
  await app.evaluate(`document.querySelector('.hm-reading-btn').click()`)
  await waitFor(() => app.evaluate(`!!document.querySelector(${JSON.stringify(replaceSelector)})`), 'editing mode restores replacement controls')
  const buttonPoint = await app.evaluate(`(() => { const r = document.querySelector('.findbar-textbtn').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })()`)
  for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
    await send('Input.dispatchMouseEvent', { type, ...buttonPoint, button: 'left', clickCount: 1 })
  }
  await waitFor(() => app.evaluate(`document.querySelector('.findbar-count').textContent === '1/2'`), 'button replaces first match')
  assert.equal(await app.evaluate(`document.activeElement === document.querySelector('.findbar-textbtn')`), true, 'replace button retains native click focus')
  await pressKey(send, { key: ' ', code: 'Space' })
  await waitFor(() => app.evaluate(`document.querySelector('.findbar-count').textContent === '1/1'`), 'Space on the focused button replaces the next match')
  await focus(replaceSelector)
  await pressKey(send, { key: 'Enter', modifiers: 8 })
  await closePrompt()
  await app.evaluate(`document.querySelector('.hm-close-prompt [data-action=save]').click()`)
  await waitFor(async () => await readFile(file, 'utf8') === expected, 'save-and-close writes the latest rich transaction')
  await waitFor(() => app.evaluate(`![...document.querySelectorAll('.tab-title')].some(n => n.textContent === 'structured.md')`), 'saved tab closes')
  console.log('PASS replace family: same-text clean, immediate close/cancel, exact structured source, single undo, reading mode, save-and-close')
} finally {
  await stopBuiltElectron(app)
}
const reopened = await launchBuiltElectron({ profileDir: join(root, 'reopened'), port: 29800 + process.pid % 70, appArgs: [file] })
try {
  await enableHiddenFrames(reopened)
  await waitFor(() => reopened.evaluate(`(${pm})?.querySelector('strong')?.textContent === 'fixed' && (${pm})?.querySelector('td')?.textContent === 'fixed'`), 'saved rich structure survives cold reopen')
  assert.equal(await readFile(file, 'utf8'), expected)
  assert.equal(await reopened.evaluate(`!!document.querySelector('.status-dot.mod')`), false)
  console.log('PASS full reopen: formatted paragraph, compact list and table remain exact and clean')
} finally {
  await stopBuiltElectron(reopened)
}
