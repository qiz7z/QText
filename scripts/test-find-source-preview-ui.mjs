import assert from 'node:assert/strict'
import { mkdtemp, writeFile, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { launchBuiltElectron, enableHiddenFrames, stopBuiltElectron } from './lib/electron-test-app.mjs'
import { pm, waitFor } from './lib/multi-window.mjs'
import { typeTextLikeUser, pressKey, MOD_MODIFIER } from './lib/human-input.mjs'

const root = await mkdtemp(join(tmpdir(), 'qtext-find-preview-'))
const file = join(root, 'document.md')
const fixture = '# needle heading\n\nneedle body\n\n- compact\n- second\n\n| label | value |\n|---|---|\n| key | **bold** |\n'
const original = process.argv.includes('--crlf') ? fixture.replaceAll('\n', '\r\n') : fixture
const expected = original.replaceAll('needle', 'found')
const other = join(root, 'other.md')
await writeFile(other, 'Other untouched\n')
await writeFile(file, original)
const app = await launchBuiltElectron({ profileDir: join(root, 'profile'), port: 29000 + process.pid % 80, appArgs: ['--tabs', '--lang=zh-CN', other, file] })
const { evaluate, send } = app
const richUpdated = root => `(${root})?.textContent.includes('found heading') && (${root})?.textContent.includes('found body') && !(${root})?.textContent.includes('needle')`
console.log('TRACE', app.child.pid)
try {
  await enableHiddenFrames(app)
  await waitFor(() => evaluate(`(${pm})?.textContent.includes('needle body')`), 'document ready')
  await evaluate(`(() => { const n = (${pm}).querySelector('p'); const r = n.getBoundingClientRect(); n.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + 20, clientY: r.top + 10 })) })()`)
  await waitFor(() => evaluate(`!!document.querySelector('[data-source-rich-toggle]')`), 'preview command')
  await evaluate(`document.querySelector('[data-source-rich-toggle]').click()`)
  await waitFor(() => evaluate(`!!document.querySelector('textarea.hm-source-rich-left') && !!document.querySelector('.hm-source-rich-right .ProseMirror')`), 'source + preview ready')
  assert.equal(await evaluate(`document.querySelector('.hm-source-rich-right .ProseMirror').contentEditable`), 'false', 'preview remains read only')
  assert.equal(await evaluate(`!!document.querySelector('.status-dot.mod')`), false)
  await evaluate(`document.querySelector('textarea.hm-source-rich-left').focus()`)
  await pressKey(send, { key: 'f', modifiers: MOD_MODIFIER })
  await waitFor(() => evaluate(`!!document.querySelector('.findbar input')`), 'find')
  await evaluate(`document.querySelector('.findbar input').focus()`)
  await typeTextLikeUser(send, 'needle')
  await waitFor(() => evaluate(`document.querySelector('.findbar-count')?.textContent === '1/2'`), 'source matches')
  await evaluate(`document.querySelector('.findbar-row:nth-child(2) input').focus()`)
  await typeTextLikeUser(send, 'found')
  if (process.argv.includes('--tab-exit')) {
    await evaluate(`(() => { document.querySelector('.findbar-textbtn:last-child').click(); document.querySelector('.tab[title$="other.md"]').click() })()`)
    await waitFor(() => evaluate(`document.querySelector('.tab.active')?.textContent.includes('other.md') && (${pm})?.textContent.includes('Other untouched')`), 'switch away during pending preview')
    await evaluate(`document.querySelector('.tab[title$="document.md"]').click()`)
    await waitFor(() => evaluate(`!!document.querySelector('textarea.hm-source-rich-left') && ${richUpdated(pm)}`), 'returning tab must show the latest projection')
    await evaluate(`document.querySelector('.hm-save-fab').click()`)
    await waitFor(async () => await readFile(file, 'utf8') === expected, 'save after tab switch preserves exact source')
    assert.equal(await readFile(other, 'utf8'), 'Other untouched\n')
    console.log('PASS pending source + preview: switching tabs settles the correct document and preserves source bytes')
  } else if (process.argv.includes('--type-exit')) {
    await evaluate(`document.querySelector('textarea.hm-source-rich-left').focus()`)
    await pressKey(send, { key: 'Home', modifiers: MOD_MODIFIER })
    await typeTextLikeUser(send, 'prefix ')
    await evaluate(`document.querySelector('.hm-source-rich-close').click()`)
    await waitFor(() => evaluate(`!document.querySelector('textarea.source-editor') && (${pm})?.textContent.startsWith('prefix # needle heading')`), 'immediate exit after per-character typing preserves latest source')
    await evaluate(`document.querySelector('.hm-save-fab').click()`)
    await waitFor(async () => await readFile(file, 'utf8') === 'prefix ' + original, 'ordinary typing/exit saves exact source')
    console.log('PASS pending source + preview: ordinary incremental typing then immediate exit keeps authored source')
  } else if (process.argv.includes('--immediate-exit')) {
    await evaluate(`(() => { document.querySelector('.findbar-textbtn:last-child').click(); document.querySelector('.hm-source-rich-close').click() })()`)
    await waitFor(() => evaluate(`!document.querySelector('textarea.source-editor') && ${richUpdated(pm)}`), 'immediate exit must flush the latest source revision')
    await waitFor(() => evaluate(`!!document.querySelector('.hm-save-fab')`), 'dirty after exit')
    await evaluate(`document.querySelector('.hm-save-fab').click()`)
    await waitFor(async () => await readFile(file, 'utf8') === expected, 'save after immediate exit preserves the replacement')
    console.log('PASS pending source + preview: same-task replace/exit flushes the latest revision and saves exact source')
  } else {
    await pressKey(send, { key: 'Enter', modifiers: 8 })
    await waitFor(() => evaluate(`document.querySelector('textarea.hm-source-rich-left')?.value === ${JSON.stringify(expected.replaceAll('\r\n', '\n'))}`), 'exact source replace')
    await waitFor(() => evaluate(`!!document.querySelector('.hm-save-fab')`), 'dirty')
    await evaluate(`document.querySelector('.hm-save-fab').click()`)
    await waitFor(async () => await readFile(file, 'utf8') === expected, 'immediate save uses authored source')
    await waitFor(() => evaluate(`${richUpdated("document.querySelector('.hm-source-rich-right .ProseMirror')")}`), 'replacement must refresh the rich preview')
    assert.equal(await evaluate(`document.querySelector('.hm-source-rich-right .ProseMirror').contentEditable`), 'false')
    assert.equal(await evaluate(`document.querySelector('.findbar-count')?.textContent`), '0/0')
    await evaluate(`document.querySelector('.hm-source-rich-close').click()`)
    await waitFor(() => evaluate(`!document.querySelector('textarea.source-editor') && ${richUpdated(pm)}`), 'exit preview preserves exact current rich document')
    assert.equal(await readFile(file, 'utf8'), expected)
    console.log('PASS find source + preview: exact replacement, immediate save, synchronized read-only projection, exit without stale content')
  }
} catch (error) {
  console.error('STATE', await evaluate(`({ source: document.querySelector('textarea.source-editor')?.value, rich: (${pm})?.textContent })`))
  throw error
} finally {
  await stopBuiltElectron(app)
}
