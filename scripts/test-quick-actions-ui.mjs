// Desktop quick actions: use real button hit targets and Chromium input. In
// particular, clicking the top bar must not replace text with a slash command.
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { enableHiddenFrames, launchBuiltElectron, stopBuiltElectron } from './lib/electron-test-app.mjs'
import { pm, waitFor } from './lib/multi-window.mjs'
import { sleep } from './lib/cdp.mjs'
import { MOD_MODIFIER as mod, pressKey, typeTextLikeUser } from './lib/human-input.mjs'

const dir = await mkdtemp(join(tmpdir(), 'qtext-quick-'))
const file = join(dir, 'quick.md')
const port = 29800 + process.pid % 100
const panel = '.quick-actions'
const action = (id) => `.quick-action[data-command="editor.${id}"]`
const trigger = '.topbar .quick-trigger'
const code = action('insert.code')
const table = action('insert.table')
const source = "[...document.querySelectorAll('textarea.source-editor')].find(n => n.offsetParent)"
let app
const ev = (expr) => app.evaluate(expr)
const send = (...args) => app.send(...args)
const key = (key, modifiers = 0) => pressKey(send, { key, modifiers, code: /^[a-z]$/i.test(key) ? `Key${key.toUpperCase()}` : key })
const wait = (exp, label) => waitFor(() => ev(`Boolean(${exp})`), label)
const query = (selector) => `document.querySelector(${JSON.stringify(selector)})`
const click = async (selector) => {
  const point = await ev(`(() => {
    const n = ${query(selector)}
    if (!n) return null
    n.scrollIntoView({ block: 'nearest' })
    const r = n.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2
    return n.contains(document.elementFromPoint(x, y)) && { x, y }
  })()`)
  assert.ok(point, `unreachable ${selector}`)
  for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
    await send('Input.dispatchMouseEvent', { ...point, type, button: 'left', clickCount: 1, buttons: type === 'mousePressed' ? 1 : 0 })
  }
  await sleep(150)
}
const select = async (text, start = text.length, end = start, root = pm) => {
  await ev(`(() => {
    const root = ${root}
    const p = [...root.children].find(n => n.textContent === ${JSON.stringify(text)})
    root.focus()
    getSelection().setBaseAndExtent(p.firstChild, ${start}, p.firstChild, ${end})
  })()`)
  await sleep(100)
}
async function launch() {
  app = await launchBuiltElectron({ profileDir: join(dir, 'profile'), port, appArgs: ['--tabs', '--lang=zh-CN', file] })
  await enableHiddenFrames(app)
  await wait(`(${pm})?.isContentEditable && (${pm}).textContent.includes('尾段')`, 'editable document')
}
const open = async () => {
  await click(trigger)
  await wait(query(panel), 'panel')
}
const pick = async (id) => {
  await open()
  await click(action(id))
  assert.ok(!await ev(`!!${query(panel)}`), `menu stayed open: ${id}`)
}
const count = (selector) => ev(`(${pm}).querySelectorAll('${selector}').length`)
const save = async (token) => {
  await ev("document.querySelector('.hm-save-fab').click()")
  return waitFor(async () => {
    const text = await readFile(file, 'utf8')
    return text.includes(token) && text
  }, `saved ${token}`)
}
const toggleSource = () => ev(`[...document.querySelectorAll('.status-right .status-btn')].find(b => /源码|富文本/.test(b.textContent)).click()`)

try {
  await writeFile(file, '# 标题\n\n左边右边\n\n保留选中内容\n\n尾段\n')
  await launch()
  await select('左边右边', 2)
  await open()
  assert.equal(await ev(`document.querySelectorAll('.quick-action:enabled').length`), 12)
  assert.equal(await ev(`${query(code)}.querySelector('kbd').textContent`), mod === 4 ? '⌘⇧K' : 'Ctrl+Shift+K')
  assert.equal(await ev(`${query(table)}.querySelector('kbd').textContent`), mod === 4 ? '⌘T' : 'Ctrl+T')
  await key('ArrowDown')
  assert.equal(await ev(`document.activeElement === ${query(table)}`), true)
  await key('Escape')
  await wait(`!${query(panel)} && document.activeElement === (${pm})`, 'Escape restores editor')
  assert.equal(await ev(`!!document.querySelector('.tab.active .dirty')`), false)
  await pick('insert.code')
  await wait(`document.activeElement.matches('.cm-content')`, 'code focus')
  await typeTextLikeUser(send, 'alpha')
  const first = await save('alpha')
  assert.match(first, /左边\s+```\s+alpha\s+```\s+右边/)
  assert.equal(await count('.milkdown-code-block'), 1)
  console.log('PASS code click, caret, immediate typing and save')

  await select('保留选中内容', 2, 4)
  await pick('insert.table')
  await wait(`(${pm}).querySelectorAll('table tr').length === 3`, '3 rows')
  assert.equal(await count('table th'), 3)
  await typeTextLikeUser(send, '列名')
  const second = await save('列名')
  assert.match(second, /保留选中内容\s+\|\s*列名/)
  assert.ok(second.includes('alpha') && second.includes('尾段'))
  await toggleSource()
  await wait(`${source}?.value.includes('列名')`, 'source sync')
  assert.equal(await ev(`${source}.value.trim()`), second.trim())
  await open()
  assert.equal(await ev(`document.querySelectorAll('.quick-action:enabled').length`), 0)
  await key('Escape')
  await toggleSource()
  await wait(`(${pm})?.isContentEditable`, 'rich mode')
  await click('.hm-reading-btn')
  await open()
  assert.equal(await ev(`document.querySelectorAll('.quick-action:enabled').length`), 0)
  await key('Escape')
  await click('.hm-reading-btn')
  await stopBuiltElectron(app)
  app = null
  await launch()
  assert.equal(await count('table th'), 3)
  assert.equal(await count('.milkdown-code-block'), 1)
  assert.ok(await ev(`(${pm}).textContent.includes('保留选中内容') && (${pm}).textContent.includes('列名')`))
  console.log('PASS table click, selection preservation, source, read-only and full reopen')

  await select('尾段')
  await key('t', mod)
  await wait(`(${pm}).querySelectorAll('table th').length === 6`, 'table shortcut')
  await key('z', mod)
  await wait(`(${pm}).querySelectorAll('table th').length === 3`, 'undo table')
  await select('尾段')
  await key('k', mod | 8)
  await wait(`(${pm}).querySelectorAll('.milkdown-code-block').length === 2`, 'code shortcut')
  await typeTextLikeUser(send, 'omega')
  assert.ok((await save('omega')).includes('尾段'))
  console.log('PASS default shortcuts and undo')

  await select('尾段')
  await pick('block.h2')
  await wait(`(${pm}).querySelector('h2')?.textContent === '尾段'`, 'heading')
  await pick('block.h2')
  await wait(`!(${pm}).querySelector('h2')`, 'toggle to paragraph')
  for (const [kind, text, check] of [
    ['math', 'xyz', /(?:\$\$|```LaTeX)\s*xyz/],
    ['mermaid', 'graph', /```mermaid\s+graph/],
    ['bullet', '一项', /[-*+] 一项/],
    ['ordered', '二项', /1\. 二项/],
    ['task', '待处理', /[-*+] \[ \] 待处理/],
    ['divider', '分隔', /(?:\*\*\*|---)\s+分隔/]
  ]) {
    await select('尾段')
    await key('Enter')
    await pick('insert.' + kind)
    await typeTextLikeUser(send, text)
    assert.match(await save(text), check, kind)
  }
  console.log('PASS headings, empty-line insertion, formula, diagram, lists and divider')

  await open()
  await click('.quick-configure')
  await wait(query('.settings-shortcut-search'), 'shortcut settings')
  const settingsRow = (name) => `[...document.querySelectorAll('.settings-shortcut-row')].find(n => n.querySelector('.settings-shortcut-title').textContent === '${name}')`
  await ev(`${settingsRow('表格')}.querySelector('.settings-shortcut-action').click()`)
  await ev(`${settingsRow('代码块')}.querySelector('.settings-shortcut-recorder').click()`)
  await sleep(120)
  await key('j', mod | 8)
  await wait(`JSON.parse(localStorage.getItem('qtext.keybindings.v1')).overrides['editor.insert.code']?.length`, 'rebound shortcut')
  await ev(`document.querySelector('.shortcut-mode-row .settings-segmented-option:last-child').click()`)
  const guideCode = query('.shortcut-guide-row[data-command="editor.insert.code"]')
  await wait(`${guideCode}?.querySelector('p').textContent.includes('高亮语法')`, 'Chinese shortcut guide')
  assert.equal(await ev(`${guideCode}.querySelector('kbd').textContent`), mod === 4 ? '⌘⇧J' : 'Ctrl+Shift+J')
  await ev(`document.querySelector('.settings-shortcut-search').focus()`)
  await typeTextLikeUser(send, '待办')
  await wait(`document.querySelector('.shortcut-guide-row')?.dataset.command === 'editor.insert.task'`, 'Chinese purpose search')
  await ev(`[...document.querySelectorAll('.tab')].find(t => t.textContent.includes('quick.md')).click()`)
  await wait(`(${pm})?.isContentEditable`, 'return to document')
  await select('尾段')
  await open()
  assert.equal(await ev(`${query(table)}.querySelector('code').textContent`), '/table')
  assert.equal(await ev(`${query(code)}.querySelector('kbd').textContent`), mod === 4 ? '⌘⇧J' : 'Ctrl+Shift+J')
  await key('Escape')
  const before = await count('.milkdown-code-block')
  await key('t', mod)
  await key('k', mod | 8)
  assert.equal(await count('.milkdown-code-block'), before)
  assert.equal(await count('table th'), 3)
  await key('j', mod | 8)
  await wait(`(${pm}).querySelectorAll('.milkdown-code-block').length === ${before + 1}`, 'new binding')
  console.log('PASS custom and cleared bindings')

  await click('.topbar [aria-label="分屏"]')
  const right = query('.hm-pane-right .ProseMirror')
  await wait(`${right}?.isContentEditable`, 'right pane')
  await ev(`${right}.focus()`)
  await wait(query('.hm-pane-right.hm-focused'), 'focus right pane')
  const rightBefore = await ev(`${right}.querySelectorAll('table th').length`)
  await open()
  await key('ArrowDown')
  await key('Enter')
  await wait(`${right}.querySelectorAll('table th').length === ${rightBefore + 3}`, 'insert right via Enter')
  assert.equal(await ev(`document.querySelector('.hm-pane-left .ProseMirror').querySelectorAll('table th').length`), 3)
  console.log('PASS keyboard navigation and focused split pane')

  await send('Emulation.setDeviceMetricsOverride', { width: 720, height: 460, mobile: false, deviceScaleFactor: 1 })
  await sleep(300)
  await open()
  assert.ok(await ev(`(() => {
    const menu = ${query(panel)}
    const r = menu.getBoundingClientRect()
    return r.left > 0 && r.top > 0 && r.bottom < innerHeight && r.right < innerWidth && menu.scrollHeight > menu.clientHeight
  })()`), 'narrow popover stays inside the viewport')
  await key('j', mod | 8)
  await wait(`!${query(panel)} && document.activeElement.matches('.cm-content')`, 'binding while open')
  await open()
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', x: 20, y: 230, clickCount: 1 })
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', x: 20, y: 230, clickCount: 1 })
  await wait(`!${query(panel)}`, 'outside click dismisses')
  console.log('PASS narrow window, binding while open and outside click')
} catch (error) {
  if (app) console.error(await ev(`({active: document.activeElement.className, menu: ${query(panel)}?.innerText, doc: (${pm})?.innerText.replace(/\\s+/g, " ").slice(0, 240), tables: (${pm})?.querySelectorAll("table").length, headers: (${pm})?.querySelectorAll("table th").length, tracePid: ${app.child.pid}})`), await readFile(file, 'utf8'))
  throw error
} finally {
  if (app) await stopBuiltElectron(app)
  await rm(dir, { recursive: true, force: true })
}
