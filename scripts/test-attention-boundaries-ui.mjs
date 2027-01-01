import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { launchBuiltElectron, stopBuiltElectron, enableHiddenFrames } from './lib/electron-test-app.mjs'
import { sleep } from './lib/cdp.mjs'
import { pressKey, typeTextLikeUser } from './lib/human-input.mjs'

const root = await mkdtemp(join(tmpdir(), 'qtext-attention-boundaries-'))
const port = 28400 + process.pid % 100
const scenarios = [
  { source: 'x **foo.** y\n', needle: ' y', expected: 'x **foo.**&#x61;bcy\n' },
  { source: '+ **<font>max</font>** plain\n+ b\n', needle: ' plain', expected: '+ **<font>max</font>**&#x61;bcplain\n+ b\n' }
]
const waitFor = async (check, label) => {
  for (let i = 0; i < 100; i += 1) { const value = await check(); if (value) return value; await sleep(100) }
  throw new Error(label)
}
const launch = async (file, name) => {
  const app = await launchBuiltElectron({ profileDir: join(root, name), port, appArgs: [file] })
  await enableHiddenFrames(app)
  await waitFor(() => app.evaluate('Boolean(globalThis.__hmSourceReprintHarness)'), 'editor harness not ready')
  return app
}
let app
try {
  for (const [index, scenario] of scenarios.entries()) {
    const file = join(root, `boundary-${index}.md`)
    await writeFile(file, scenario.source)
    app = await launch(file, `edit-${index}`)
    const result = await app.evaluate(`(() => {
      const h = globalThis.__hmSourceReprintHarness
      const fixtures = []
      for (const marker of ['**', '__', '*', '_', '~~']) {
        for (const body of ['foo.', '.foo', '<font>max</font>', '「重点」', '\\u{1F600}']) {
          for (const [before, after] of [['&#x61;', '&#x62;'], ['前', '后'], ['&#x1F600;', '&#x1F680;']]) {
            fixtures.push(before + marker + body + marker + after + '\\n')
          }
        }
      }
      return fixtures.map(source => {
        const doc = h.parse(source)
        const markdown = h.serialize(doc)
        return {source, markdown, ok: h.equivalentForReprint(markdown, doc)}
      })
    })()`)
    assert.deepEqual(result.filter((entry) => !entry.ok), [], 'attention family must round-trip against the original document')
    const point = await app.evaluate(`(() => {
      const editor = [...document.querySelectorAll('.ProseMirror')].find(node => node.offsetParent)
      const walk = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT)
      while (walk.nextNode()) {
        const node = walk.currentNode
        const at = node.data.indexOf(${JSON.stringify(scenario.needle)})
        if (at < 0) continue
        node.parentElement.scrollIntoView({block:'center'})
        const range = document.createRange()
        range.setStart(node, at + 1); range.collapse(true)
        const r = range.getClientRects()[0]
        return {x:r.left, y:r.top + r.height / 2}
      }
    })()`)
    assert.ok(point, 'ordinary text after bold must be clickable')
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
      await app.send('Input.dispatchMouseEvent', {type, ...point, button:'left', clickCount:1})
    }
    await pressKey(app.send, { key:'ArrowLeft', modifiers:8 })
    assert.equal(await app.evaluate('getSelection().toString()'), ' ', 'select only the ordinary space, not the bold text')
    await typeTextLikeUser(app.send, 'abc', {delayMs:80})
    await sleep(700)
    assert.equal(await app.evaluate(`Boolean(document.querySelector('.hm-save-fab'))`), true, 'the edit must be dirty')
    await app.evaluate(`document.querySelector('.hm-save-fab').click()`)
    await waitFor(async () => await readFile(file, 'utf8') === scenario.expected, 'saved bytes did not match the typed edit')
    assert.deepEqual(await app.evaluate(`(globalThis.__hmSourceReprintTrace || []).filter(entry => entry.phase === 'declined')`), [])
    // Use the visible mode control rather than assuming a configurable shortcut.
    await app.evaluate(`(() => {
      if ([...document.querySelectorAll('textarea.source-editor')].some(n => n.offsetParent)) return
      ;[...document.querySelectorAll('.status-btn')].find(n => n.offsetParent && /源码|Source/.test(n.title || ''))?.click()
    })()`)
    const source = await waitFor(() => app.evaluate(`[...document.querySelectorAll('textarea.source-editor')].find(n => n.offsetParent)?.value`), 'source mode not ready')
    assert.equal(source, scenario.expected)
    await stopBuiltElectron(app, {removeProfile:true}); app = null
    app = await launch(file, `reopen-${index}`)
    assert.equal(await app.evaluate(`globalThis.__hmSourceReprintHarness.liveSource()`), scenario.expected)
    assert.equal(await app.evaluate(`Boolean([...document.querySelectorAll('.ProseMirror')].find(n=>n.offsetParent)?.querySelector('strong'))`), true, 'bold survives a full reopen')
    await stopBuiltElectron(app, {removeProfile:true}); app = null
    console.log(`PASS attention boundary ${index + 1}: 75 family round-trips, per-character edit, source, save, cold reopen`)
  }
} finally {
  if (app) await stopBuiltElectron(app, {removeProfile:true})
}
