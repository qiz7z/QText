import assert from 'node:assert/strict'
import { mkdtemp, writeFile, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { launchBuiltElectron, enableHiddenFrames, stopBuiltElectron } from './lib/electron-test-app.mjs'
import { pm, waitFor } from './lib/multi-window.mjs'
import { typeTextLikeUser, pressKey, MOD_MODIFIER } from './lib/human-input.mjs'

const root = await mkdtemp(join(tmpdir(), 'qtext-replace-focus-'))
const original = 'needle alpha needle beta needle\n'
const replacement = '替换'
const replaceSelector = '.findbar-row:nth-child(2) input'
const refocus = process.argv.includes('--refocus')
for (const extension of ['txt', 'md']) {
  const file = join(root, 'document.' + extension)
  await writeFile(file, original)
  const app = await launchBuiltElectron({ profileDir: join(root, 'profile-' + extension), port: 29700 + process.pid % 70, appArgs: [file] })
  const send = (...args) => app.send(...args)
  const text = () => app.evaluate(`document.querySelector('textarea.source-editor')?.value ?? (${pm})?.textContent`)
  try {
    await enableHiddenFrames(app)
    await waitFor(() => app.evaluate(`!!document.querySelector('textarea.source-editor') || !!(${pm})?.textContent.includes('needle')`), 'document ready')
    await app.evaluate(`(document.querySelector('textarea.source-editor') || (${pm})).focus()`)
    await pressKey(send, { key: 'f', code: 'KeyF', modifiers: MOD_MODIFIER })
    await waitFor(() => app.evaluate(`!!document.querySelector('.findbar input')`), 'find open')
    await app.evaluate(`document.querySelector('.findbar input').focus()`)
    await typeTextLikeUser(send, 'needle')
    await waitFor(() => app.evaluate(`document.querySelector('.findbar-count')?.textContent === '1/3'`), 'three results')
    await app.evaluate(`document.querySelector(${JSON.stringify(replaceSelector)}).focus()`)
    await typeTextLikeUser(send, replacement)
    for (const remaining of [2, 1, 0]) {
      if (refocus) await app.evaluate(`document.querySelector(${JSON.stringify(replaceSelector)}).focus()`)
      await pressKey(send, { key: 'Enter', modifiers: remaining === 0 ? 8 : 0 })
      await waitFor(async () => ((await text()).match(/needle/g) || []).length === remaining, 'replace updates content')
      if (!refocus) assert.equal(await app.evaluate(`document.activeElement === document.querySelector(${JSON.stringify(replaceSelector)})`), true, `${extension}: replacement must not steal focus from its input`)
      await waitFor(() => app.evaluate(`document.querySelector('.findbar-count')?.textContent === '${remaining ? '1/' + remaining : '0/0'}'`), 'updated result count')
    }
    await waitFor(() => app.evaluate(`!!document.querySelector('.status-dot.mod')`), 'real replacements mark the document dirty')
    // Hidden windows cannot receive native menu accelerators (Ctrl/Cmd+S).
    await app.evaluate(`document.querySelector('.hm-save-fab').click()`)
    await waitFor(async () => await readFile(file, 'utf8') === original.replaceAll('needle', replacement), 'all replacements saved exactly')
    await waitFor(() => app.evaluate(`!document.querySelector('.status-dot.mod')`), 'saved state')
    if (refocus) await app.evaluate(`document.querySelector(${JSON.stringify(replaceSelector)}).focus()`)
    await pressKey(send, { key: 'Escape' })
    await waitFor(() => app.evaluate(`!document.querySelector('.findbar')`), 'Escape still closes the bar after repeated replacement')
    console.log('PASS', extension, refocus ? 'replace intent, counts, dirty and exact save' : 'repeated Enter / Shift+Enter preserve replace focus, counts, dirty and exact save')
  } finally {
    await stopBuiltElectron(app)
  }
  const reopened = await launchBuiltElectron({ profileDir: join(root, 'reopen-' + extension), port: 29700 + process.pid % 70, appArgs: [file] })
  try {
    await enableHiddenFrames(reopened)
    await waitFor(() => reopened.evaluate(`(document.querySelector('textarea.source-editor')?.value ?? (${pm})?.textContent)?.includes('替换 alpha 替换 beta 替换')`), 'saved replacements survive full reopen')
    assert.equal(await reopened.evaluate(`!!document.querySelector('.status-dot.mod')`), false, 'cold reopen is clean')
  } finally {
    await stopBuiltElectron(reopened)
  }
}
