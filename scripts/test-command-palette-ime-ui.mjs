// Controlled native composition / 229 events, not a real OS IME certification.
import assert from 'node:assert/strict'
import { mkdtemp, writeFile, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { launchBuiltElectron, enableHiddenFrames, stopBuiltElectron } from './lib/electron-test-app.mjs'
import { pm, waitFor } from './lib/multi-window.mjs'
import { typeTextLikeUser, pressKey, MOD_MODIFIER } from './lib/human-input.mjs'
import { sleep } from './lib/cdp.mjs'

const root = await mkdtemp(join(tmpdir(), 'qtext-palette-ime-'))
const file = join(root, 'document.md')
await writeFile(file, 'Palette fixture\n')
const app = await launchBuiltElectron({ profileDir: join(root, 'profile'), port: 29100 + process.pid % 80, appArgs: ['--lang=zh-CN', file] })
const { evaluate, send } = app
const snapshot = () => evaluate(`({ open: !!document.querySelector('.palette'), selected: document.querySelector('.palette-item.sel')?.textContent, tab: document.querySelector('.tab.active')?.textContent, query: document.querySelector('.palette-input input')?.value })`)
try {
  await enableHiddenFrames(app)
  await waitFor(() => evaluate(`(${pm})?.textContent.includes('Palette fixture')`), 'document ready')
  await evaluate(`document.querySelector('.topbar button[aria-label="命令面板"]').click()`)
  await waitFor(() => evaluate(`document.querySelectorAll('.palette-item').length > 2`), 'palette ready')
  await evaluate(`document.querySelector('.palette-input input').focus()`)
  await pressKey(send, { key: 'ArrowDown' })
  const before = await snapshot()
  for (const fallback of [false, true]) {
    for (const key of ['ArrowDown', 'ArrowUp', 'Enter', 'Escape']) {
      const prevented = await evaluate(`(() => {
        const input = document.querySelector('.palette-input input')
        const event = new KeyboardEvent('keydown', { key: ${JSON.stringify(key)}, bubbles: true, cancelable: true, isComposing: ${!fallback}, keyCode: ${fallback ? 229 : 0} })
        input.dispatchEvent(event)
        return event.defaultPrevented
      })()`)
      assert.equal(prevented, false, `IME ${key} must not be consumed (229=${fallback})`)
      await sleep(80)
      assert.deepEqual(await snapshot(), before, `IME ${key} cannot choose, move or close commands`)
    }
  }
  await pressKey(send, { key: 'ArrowDown' })
  assert.notEqual((await snapshot()).selected, before.selected, 'ordinary Down navigates')
  await pressKey(send, { key: 'ArrowUp' })
  assert.equal((await snapshot()).selected, before.selected, 'ordinary Up navigates')
  await pressKey(send, { key: 'Escape' })
  await waitFor(() => evaluate(`!document.querySelector('.palette')`), 'ordinary Escape closes')
  await evaluate(`document.querySelector('.topbar button[aria-label="命令面板"]').click()`)
  await waitFor(() => evaluate(`!!document.querySelector('.palette-input input')`), 'reopen')
  await evaluate(`document.querySelector('.palette-input input').focus()`)
  await typeTextLikeUser(send, '在文件中查找')
  await waitFor(() => evaluate(`document.querySelectorAll('.palette-item').length === 1`), 'filter exact find command')
  await pressKey(send, { key: 'Enter' })
  await waitFor(() => evaluate(`!document.querySelector('.palette') && !!document.querySelector('.findbar')`), 'ordinary Enter executes command')
  assert.equal(await readFile(file, 'utf8'), 'Palette fixture\n')
  console.log('PASS command palette: composing/229 arrows, Enter, Escape stay with IME; ordinary navigation/filter/execute/close work')
} finally {
  await stopBuiltElectron(app)
}
