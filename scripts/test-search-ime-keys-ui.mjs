// Controlled IME key-event regression, not a certification of a real OS IME.
// Query/replacement content is entered one committed character at a time.
import assert from 'node:assert/strict'
import { mkdtemp, writeFile, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { launchBuiltElectron, enableHiddenFrames, stopBuiltElectron } from './lib/electron-test-app.mjs'
import { pm, waitFor } from './lib/multi-window.mjs'
import { typeTextLikeUser, pressKey, MOD_MODIFIER } from './lib/human-input.mjs'
import { sleep } from './lib/cdp.mjs'

const root = await mkdtemp(join(tmpdir(), 'qtext-search-ime-'))
const original = 'needle alpha needle beta needle\n'
const globalOnly = process.argv.includes('--global')

async function imeKey(app, selector, key, fallback = false, shiftKey = false) {
  return app.evaluate(`(() => {
    const input = document.querySelector(${JSON.stringify(selector)})
    input.focus()
    const event = new KeyboardEvent('keydown', {
      key: ${JSON.stringify(key)}, bubbles: true, cancelable: true,
      isComposing: ${!fallback}, keyCode: ${fallback ? 229 : 0}, shiftKey: ${shiftKey}
    })
    input.dispatchEvent(event)
    return event.defaultPrevented
  })()`)
}

async function checkFind(extension) {
  const file = join(root, 'document.' + extension)
  await writeFile(file, original)
  const app = await launchBuiltElectron({ profileDir: join(root, 'profile-' + extension), port: 29600 + process.pid % 70, appArgs: [file] })
  const send = (...args) => app.send(...args)
  const text = () => app.evaluate(`document.querySelector('textarea.source-editor')?.value ?? (${pm})?.textContent`)
  const count = () => app.evaluate(`document.querySelector('.findbar-count')?.textContent`)
  try {
    await enableHiddenFrames(app)
    await waitFor(() => app.evaluate(`!!document.querySelector('textarea.source-editor') || !!(${pm})?.textContent.includes('needle')`), 'document ready')
    await app.evaluate(`(document.querySelector('textarea.source-editor') || (${pm})).focus()`)
    await pressKey(send, { key: 'f', code: 'KeyF', modifiers: MOD_MODIFIER })
    await waitFor(() => app.evaluate(`!!document.querySelector('.findbar input')`), 'find open')
    await app.evaluate(`document.querySelector('.findbar input').focus()`)
    await typeTextLikeUser(send, 'needle')
    await waitFor(async () => await count() === '1/3', 'three matches')
    for (const fallback of [false, true]) {
      for (const key of ['Enter', 'Escape']) {
        assert.equal(await imeKey(app, '.findbar input', key, fallback), false, `${extension}: IME ${key} must not be consumed by find (fallback=${fallback})`)
        await sleep(120)
        assert.equal(await count(), '1/3', `${extension}: IME ${key} must not step or close find`)
      }
    }
    await pressKey(send, { key: 'Enter' })
    await waitFor(async () => await count() === '2/3', 'normal Enter steps forward')
    await pressKey(send, { key: 'Enter', modifiers: 8 })
    await waitFor(async () => await count() === '1/3', 'normal Shift+Enter steps backward')
    const replace = '.findbar-row:nth-child(2) input'
    await app.evaluate(`document.querySelector(${JSON.stringify(replace)}).focus()`)
    await typeTextLikeUser(send, '替换')
    const before = await text()
    for (const fallback of [false, true]) {
      for (const shift of [false, true]) {
        assert.equal(await imeKey(app, replace, 'Enter', fallback, shift), false, 'IME must not replace text')
        await sleep(120)
        assert.equal(await text(), before, 'candidate confirmation must not mutate the document')
      }
      await imeKey(app, replace, 'Escape', fallback)
      assert.equal(await app.evaluate(`!!document.querySelector('.findbar')`), true, 'IME Escape must leave replace open')
    }
    assert.equal(await app.evaluate(`!!document.querySelector('.status-dot.mod')`), false, 'IME candidate keys do not mark the document dirty')
    assert.equal(await readFile(file, 'utf8'), original)
    await pressKey(send, { key: 'Enter' })
    await waitFor(async () => (await text()).includes('替换'), 'normal Enter replaces one')
    assert.equal((await text()).match(/needle/g)?.length, 2)
    // Keep this explicit command scoped to the replacement input.
    await app.evaluate(`document.querySelector(${JSON.stringify(replace)}).focus()`)
    await pressKey(send, { key: 'Enter', modifiers: 8 })
    await waitFor(async () => !(await text()).includes('needle'), 'normal Shift+Enter replaces all remaining matches')
    await app.evaluate(`document.querySelector(${JSON.stringify(replace)}).focus()`)
    await pressKey(send, { key: 'Escape' })
    await waitFor(() => app.evaluate(`!document.querySelector('.findbar')`), 'normal Escape closes find')
    console.log('PASS', extension, 'find/replace: composing Enter/Escape, 229 fallback, no dirty/disk edits, normal shortcuts')
  } finally {
    await stopBuiltElectron(app)
  }
}

async function checkGlobal() {
  const file = join(root, 'workspace.txt')
  const workspaceText = 'needle first\nneedle second\nneedle third\n'
  await writeFile(file, workspaceText)
  const app = await launchBuiltElectron({ profileDir: join(root, 'global-profile'), port: 29600 + process.pid % 70, appArgs: [root] })
  const send = (...args) => app.send(...args)
  try {
    await enableHiddenFrames(app)
    await waitFor(() => app.evaluate(`!!document.querySelector('.activity-search')`), 'global search control ready')
    await app.evaluate(`document.querySelector('.activity-search').click()`)
    await waitFor(() => app.evaluate(`!!document.querySelector('.gsearch-input')`), 'global search open')
    await app.evaluate(`document.querySelector('.gsearch-input').focus()`)
    await typeTextLikeUser(send, 'needle')
    await waitFor(() => app.evaluate(`document.querySelectorAll('.gsearch-item').length === 3`), 'workspace result')
    const before = await app.evaluate(`document.querySelector('.tab.active')?.textContent`)
    for (const fallback of [false, true]) {
      for (const key of ['ArrowDown', 'ArrowUp', 'Enter', 'Escape']) {
        assert.equal(await imeKey(app, '.gsearch-input', key, fallback), false, `global IME ${key} must not be consumed`)
        await sleep(120)
        assert.equal(await app.evaluate(`document.querySelector('.gsearch-input').value`), 'needle', 'IME Escape does not clear the query')
        assert.equal(await app.evaluate(`document.querySelector('.tab.active')?.textContent`), before, 'IME Enter does not activate a result')
        assert.equal(await app.evaluate(`document.activeElement?.className`), 'gsearch-input')
        assert.equal(await app.evaluate(`document.querySelector('.gsearch-item.active')?.dataset.idx`), '0', 'IME arrows do not change the selected result')
      }
    }
    await pressKey(send, { key: 'ArrowDown' })
    assert.equal(await app.evaluate(`document.querySelector('.gsearch-item.active')?.dataset.idx`), '1', 'normal arrows navigate results')
    await pressKey(send, { key: 'Enter' })
    await waitFor(() => app.evaluate(`document.querySelector('.tab.active')?.textContent.includes('workspace.txt') && !!document.querySelector('.findbar')`), 'normal Enter activates the result')
    await app.evaluate(`document.querySelector('.gsearch-input').focus()`)
    await pressKey(send, { key: 'Escape' })
    await waitFor(() => app.evaluate(`document.querySelector('.gsearch-input').value === '' && !document.querySelector('.gsearch-item')`), 'normal Escape clears global query')
    assert.equal(await readFile(file, 'utf8'), workspaceText)
    console.log('PASS workspace search: composing navigation/confirm/cancel keys, 229 fallback and normal shortcuts')
  } finally {
    await stopBuiltElectron(app)
  }
}

if (globalOnly) await checkGlobal()
else for (const extension of ['txt', 'md']) await checkFind(extension)
