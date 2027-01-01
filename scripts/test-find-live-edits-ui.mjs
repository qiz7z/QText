// Real per-character edits while find remains open. No controlled textarea edits.
import assert from 'node:assert/strict'
import { mkdtemp, writeFile, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { launchBuiltElectron, enableHiddenFrames, stopBuiltElectron } from './lib/electron-test-app.mjs'
import { pm, waitFor } from './lib/multi-window.mjs'
import { typeTextLikeUser, pressKey, MOD_MODIFIER } from './lib/human-input.mjs'
import { sleep } from './lib/cdp.mjs'

const root = await mkdtemp(join(tmpdir(), 'qtext-find-edits-'))
const original = 'needle alpha needle beta needle\n'
for (const extension of (process.argv.includes('--rich') ? ['md'] : ['txt', 'md'])) {
  const file = join(root, 'document.' + extension)
  await writeFile(file, original)
  const app = await launchBuiltElectron({ profileDir: join(root, extension), port: 29200 + process.pid % 80, appArgs: [file] })
  const { evaluate, send } = app
  const body = `document.querySelector('textarea.source-editor') || (${pm})`
  const text = () => evaluate(`document.querySelector('textarea.source-editor')?.value ?? (${pm})?.textContent`)
  const count = () => evaluate(`document.querySelector('.findbar-count')?.textContent`)
  const replace = '.findbar-row:nth-child(2) input'
  const waitCount = n => waitFor(async () => (await count())?.endsWith('/' + n), extension + ': fresh match count ' + n)
  const focusBody = () => evaluate(`(${body}).focus()`)
  try {
    await enableHiddenFrames(app)
    await waitFor(() => evaluate(`(${body})?.textContent?.includes('needle') || document.querySelector('textarea.source-editor')?.value.includes('needle')`), 'document ready')
    await focusBody()
    await pressKey(send, { key: 'f', modifiers: MOD_MODIFIER })
    await waitFor(() => evaluate(`!!document.querySelector('.findbar input')`), 'find open')
    await evaluate(`document.querySelector('.findbar input').focus()`)
    await typeTextLikeUser(send, 'needle')
    await waitCount(3)
    await focusBody()
    await pressKey(send, { key: 'Home', modifiers: MOD_MODIFIER })
    await typeTextLikeUser(send, 'prefix needle ')
    await waitCount(4)
    const caret = await evaluate(`document.querySelector('textarea.source-editor')?.selectionStart ?? document.getSelection()?.anchorOffset`)
    await sleep(200)
    assert.equal(await evaluate(`document.querySelector('textarea.source-editor')?.selectionStart ?? document.getSelection()?.anchorOffset`), caret, 'background refresh cannot move the caret')
    const baseline = extension === 'txt' ? original : original.trimEnd()
    for (let undo = 0; undo < 24 && await text() !== baseline; undo++) {
      await pressKey(send, { key: 'z', modifiers: MOD_MODIFIER })
      await sleep(80)
    }
    assert.equal(await text(), baseline, 'undo returns to original content')
    await waitCount(3)
    await typeTextLikeUser(send, 'prefix needle ')
    await waitCount(4)
    await sleep(650)
    const edited = await text()
    assert.ok(edited.startsWith('prefix needle needle'), edited)
    await evaluate(`document.querySelector('.findbar input').focus()`)
    await pressKey(send, { key: 'a', modifiers: MOD_MODIFIER })
    await typeTextLikeUser(send, 'needle')
    await waitFor(async () => await count() === '1/4', 'explicit query starts at first match')
    await evaluate(`document.querySelector(${JSON.stringify(replace)}).focus()`)
    await typeTextLikeUser(send, 'found')
    // Multiple actions in one task must not reuse offsets from the first edit.
    await evaluate(`(() => { const b = document.querySelector('.findbar-textbtn'); b.click(); b.click() })()`)
    await waitCount(2)
    assert.equal(await text(), edited.replace('needle', 'found').replace('needle', 'found'), extension + ': immediate repeated replace uses fresh positions')
    await pressKey(send, { key: 'Enter', modifiers: 8 })
    await waitCount(0)
    assert.equal(await text(), edited.replaceAll('needle', 'found'), 'replace-all must preserve unrelated text')
    await waitFor(() => evaluate(`!!document.querySelector('.hm-save-fab')`), 'dirty')
    await evaluate(`document.querySelector('.hm-save-fab').click()`)
    const expected = extension === 'txt' ? edited.replaceAll('needle', 'found') : edited.replaceAll('needle', 'found') + '\n'
    await waitFor(async () => await readFile(file, 'utf8') === expected, 'exact save after live find edits')
    // Replace and close before any next animation frame; no stale repaint.
    await evaluate(`document.querySelector('.findbar input').focus()`)
    await pressKey(send, { key: 'a', modifiers: MOD_MODIFIER })
    await typeTextLikeUser(send, 'found')
    await waitCount(4)
    await evaluate(`(() => { document.querySelector('.findbar-textbtn').click(); document.querySelector('.findbar-row:first-child button:last-child').click() })()`)
    await sleep(200)
    assert.equal(await evaluate(`!!document.querySelector('.findbar') || !!CSS.highlights?.has('hm-find') || !!CSS.highlights?.has('hm-find-current') || !!document.querySelector('.hm-source-find-current')`), false, 'closed find must not repaint from a queued replacement')
    console.log('PASS', extension, 'live matches, caret preservation, undo, same-task replace, exact save, close cancels refresh')
  } catch (error) {
    console.error('STATE', extension, { count: await count(), text: await text() })
    throw error
  } finally {
    await stopBuiltElectron(app)
  }
}
