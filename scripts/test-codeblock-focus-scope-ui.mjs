import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { enableHiddenFrames, launchBuiltElectron, stopBuiltElectron } from './lib/electron-test-app.mjs'
import { pm, waitFor } from './lib/multi-window.mjs'
import { sleep } from './lib/cdp.mjs'
import { pressKey, typeTextLikeUser } from './lib/human-input.mjs'

const root = await mkdtemp(join(tmpdir(), 'qtext-codeblock-focus-scope-'))
const file = join(root, 'focus.md')
const original = '# Focus boundary\n\nPlain prose.\n\n```js\nconst value = 1\n```\n\n' + Array.from({ length: 150 }, (_, i) =>
  `## Section ${i}\n\n${'中文 English **bold** text. '.repeat(10)}\n\n- alpha\n- beta\n`).join('\n')
await writeFile(file, original)
let app = null
const events = []
let tracingDone
const attachTrace = () => app.ws.addEventListener('message', (event) => {
  const message = JSON.parse(event.data)
  if (message.method === 'Tracing.dataCollected') events.push(...message.params.value)
  if (message.method === 'Tracing.tracingComplete') tracingDone?.()
})
const launch = async (profile) => {
  app = await launchBuiltElectron({ profileDir: join(root, profile), port: 28400 + process.pid % 100, appArgs: [file] })
  await enableHiddenFrames(app)
  await app.send('Emulation.setFocusEmulationEnabled', { enabled: true })
  await waitFor(() => app.evaluate(`(${pm})?.querySelectorAll('h2').length === 150 && Boolean((${pm})?.querySelector('.cm-content'))`), 'complete rich document and CodeMirror')
  await sleep(500)
}
try {
  await launch('profile')
  attachTrace()
  await app.evaluate(`(() => { const input = document.createElement('input'); input.id = 'qtext-focus-probe'; document.body.append(input); return true })()`)
  await app.send('Tracing.start', { categories: 'devtools.timeline,disabled-by-default-devtools.timeline.invalidationTracking', transferMode: 'ReportEvents' })
  const samples = []
  for (let i = 0; i < 5; i += 1) {
    await app.evaluate(`document.getElementById('qtext-focus-probe').focus(); true`)
    await sleep(80)
    samples.push(await app.evaluate(`(() => { const editor = ${pm}; const start = performance.now(); editor.focus(); return performance.now() - start })()`))
    await sleep(80)
  }
  const done = new Promise((resolve) => { tracingDone = resolve })
  await app.send('Tracing.end')
  await done
  await writeFile(join(root, 'focus.timeline.json'), JSON.stringify({ traceEvents: events }))
  const wide = events.filter((event) => event.name === 'StyleInvalidatorInvalidationTracking' &&
    /ProseMirror/.test(event.args?.data?.nodeName || '') &&
    event.args?.data?.selectors?.some((entry) => /\.cm-content\s+:focus/.test(entry.selector || '')))
  console.log('prose focus samples ms', JSON.stringify(samples), 'CodeMirror-caused prose subtree invalidations', wide.length)
  assert.equal(wide.length, 0, 'CodeMirror widget focus must not invalidate the ProseMirror prose subtree')
  assert.equal(await app.evaluate(`document.querySelector('.tab.active .tab-close.dirty') != null`), false, 'focus alone is not an edit')
  assert.equal(await readFile(file, 'utf8'), original)

  // A temporary native widget exercises the original CodeMirror focus contract.
  // It is inserted and removed in one task, not saved into the editor document.
  const widget = await app.evaluate(`(() => {
    const content = (${pm}).querySelector('.cm-content')
    const input = document.createElement('input')
    const button = document.createElement('button')
    input.value = 'native widget selection'
    button.textContent = 'widget button'
    content.append(input, button)
    try {
      input.focus()
      input.select()
      const first = {
        marked: input.classList.contains('hm-cm-native-focus'),
        active: document.activeElement?.outerHTML.slice(0, 160),
        connected: input.isConnected,
        contentClass: content.className,
        selection: input.value.slice(input.selectionStart, input.selectionEnd),
        caret: getComputedStyle(input).caretColor,
        background: getComputedStyle(input, '::selection').backgroundColor,
        contentMarked: content.classList.contains('hm-cm-native-focus')
      }
      button.focus()
      const moved = !input.classList.contains('hm-cm-native-focus') && button.classList.contains('hm-cm-native-focus')
      content.focus()
      const cleared = !button.classList.contains('hm-cm-native-focus') && !content.classList.contains('hm-cm-native-focus')
      return { first, moved, cleared }
    } finally { input.remove(); button.remove() }
  })()`)
  console.log('native widget', JSON.stringify(widget))
  assert.equal(widget.first.marked, true)
  assert.equal(widget.first.selection, 'native widget selection')
  assert.notEqual(widget.first.caret, 'rgba(0, 0, 0, 0)')
  assert.notEqual(widget.first.background, 'rgba(0, 0, 0, 0)')
  assert.equal(widget.first.contentMarked, false, 'main CodeMirror selection remains drawn by CodeMirror')
  assert.equal(widget.moved, true)
  assert.equal(widget.cleared, true)
  await sleep(150)

  const point = await app.evaluate(`(() => { const line = (${pm}).querySelector('.cm-line'); line.scrollIntoView({block:'center'}); const r = line.getBoundingClientRect(); return { x: r.left + 12, y: r.top + r.height / 2 } })()`)
  await app.send('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', clickCount: 1, ...point })
  await app.send('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, ...point })
  const send = (...args) => app.send(...args)
  await pressKey(send, { key: 'End' })
  await typeTextLikeUser(send, ' // ok', { delayMs: 25 })
  await waitFor(() => app.evaluate(`(${pm}).querySelector('.cm-content')?.textContent.includes('const value = 1 // ok')`), 'real CodeMirror input')
  await waitFor(() => app.evaluate(`Boolean(document.querySelector('.hm-save-fab'))`), 'save control')
  await app.evaluate(`document.querySelector('.hm-save-fab').click(); true`)
  const expected = original.replace('const value = 1', 'const value = 1 // ok')
  await waitFor(async () => (await readFile(file, 'utf8')) === expected, 'exact code edit on disk')
  await stopBuiltElectron(app)
  app = null
  await launch('reopen-profile')
  assert.equal(await app.evaluate(`(${pm}).querySelector('.cm-content')?.textContent`), 'const value = 1 // ok')
  assert.equal(await readFile(file, 'utf8'), expected)
  console.log('PASS CodeMirror focus scope: bounded prose invalidation, native widgets, code input, exact save and fresh reopen')
} finally {
  if (app) await stopBuiltElectron(app)
  console.log('ARTIFACTS', root)
}
