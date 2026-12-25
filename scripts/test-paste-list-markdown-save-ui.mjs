import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { launchBuiltElectron, stopBuiltElectron } from './lib/electron-test-app.mjs'
import { sleep } from './lib/cdp.mjs'

const root = await mkdtemp(join(tmpdir(), 'qtext-list-paste-save-'))
const file = join(root, 'source.md')
const source = '# B\n\n######\n\n\n'
const lines = [
  '1. A 识别候选标签：得到稿件可能涉及的方向。',
  '2. 结构化抽取稿件内容：把标题、关键词和摘要拆成几类证据，例如研究目的/问题、方法、结果/贡献、背景。摘要里没有明确小标题时，就对句子做作用判断；判断不准的句子标成未知。',
  '3. 逐标签做语义匹配：将每个候选标签的名称、定义，与上述各类文本分别计算相关度，得到标题、关键词、目的、方法、结果等分数。',
  '4. 合成连续权重：把各部分相关度校准到 [0,1]，再按文本作用加权。例如'
]
const plain = lines.join('\n')
assert.equal(source.length, 14, 'source must match the diagnostic length')
assert.equal(plain.length, 213, 'clipboard must match the diagnostic length')
const html = '<!doctype html><html><body><ol>' + [
  '<li><p><strong>A 识别候选标签</strong>：得到稿件可能涉及的方向。</p></li>',
  '<li><p>结构化抽取稿件内容：把标题、关键词和摘要拆成几类证据，例如研究目的/问题、方法、结果/贡献、背景。摘要里没有明确小标题时，就对句子做作用判断；判断不准的句子标成未知。</p></li>',
  '<li><p>逐标签做语义匹配：将每个候选标签的名称、定义，与上述各类文本分别计算相关度，得到标题、关键词、目的、方法、结果等分数。</p></li>',
  '<li><p>合成连续权重：把各部分相关度校准到 [0,1]，再按文本作用加权。例如</p></li>'
].join('') + '</ol><pre><code><br></code></pre></body></html>'
const inspectPort = 22130 + (process.pid % 400)
const appPort = 22540 + (process.pid % 400)
await writeFile(file, source)
let app
const waitFor = async (check, message, timeout = 12000) => {
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) {
    const value = await check()
    if (value) return value
    await sleep(100)
  }
  throw new Error(message)
}
const connectMainInspector = async (expression) => {
  const targets = await (await fetch(`http://127.0.0.1:${inspectPort}/json/list`)).json()
  const target = targets.find((item) => item.type === 'node') || targets[0]
  assert.ok(target?.webSocketDebuggerUrl, 'main-process inspector target unavailable')
  const ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true })
    ws.addEventListener('error', reject, { once: true })
  })
  try {
    return await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('main-process inspector timed out')), 4000)
      ws.addEventListener('message', (message) => {
        const data = JSON.parse(message.data)
        if (data.id !== 1) return
        clearTimeout(timer)
        if (data.error || data.result?.exceptionDetails) reject(new Error(JSON.stringify(data.error || data.result.exceptionDetails)))
        else resolve(data.result?.result?.value)
      })
      ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, includeCommandLineAPI: true, awaitPromise: true, returnByValue: true } }))
    })
  } finally {
    ws.close()
  }
}
try {
  app = await launchBuiltElectron({
    profileDir: join(root, 'profile'),
    port: appPort,
    appArgs: [file, '--qtext-input-trace', `--inspect=${inspectPort}`]
  })
  await waitFor(
    () => app.evaluate(`Boolean(document.querySelector('.ProseMirror')?.pmViewDesc) && Boolean(globalThis.__hmSourceReprintHarness)`),
    'rich editor did not become ready'
  )
  const parsedSpread = JSON.parse(await app.evaluate(`(() => {
    const parsed = globalThis.__hmSourceReprintHarness.parse(['# B', '', '1. ordered', '', '- [ ] task', '- [x] done'].join(String.fromCharCode(10))).toJSON()
    const ordered = parsed.content.find((node) => node.type === 'ordered_list')
    const bullet = parsed.content.find((node) => node.type === 'bullet_list')
    const tasks = bullet?.content || []
    return JSON.stringify({
      orderedList: typeof ordered?.attrs?.spread,
      orderedItem: typeof ordered?.content?.[0]?.attrs?.spread,
      taskList: typeof bullet?.attrs?.spread,
      taskItems: tasks.map((item) => ({ spread: typeof item.attrs?.spread, checked: item.attrs?.checked, checkedType: typeof item.attrs?.checked }))
    })
  })()`))
  assert.deepEqual(parsedSpread, { orderedList: 'boolean', orderedItem: 'boolean', taskList: 'boolean', taskItems: [{ spread: 'boolean', checked: false, checkedType: 'boolean' }, { spread: 'boolean', checked: true, checkedType: 'boolean' }] })
  await app.evaluate(`(() => { window.__toasts = []; const seen = new WeakSet(); new MutationObserver(() => { for (const node of document.querySelectorAll('.hm-toast-msg')) if (!seen.has(node)) { seen.add(node); window.__toasts.push(node.textContent) } }).observe(document.body, { childList: true, subtree: true }) })()`)
  const point = await app.evaluate(`(() => {
    const editor = [...document.querySelectorAll('.ProseMirror')].find((node) => node.offsetParent)
    const heading = [...editor.querySelectorAll('h1,h2,h3,h4,h5,h6')].find((node) => node.tagName === 'H6')
    if (!heading) return null
    const rect = heading.getBoundingClientRect()
    return { x: Math.round(rect.left + Math.max(4, rect.width / 2)), y: Math.round(rect.top + rect.height / 2) }
  })()`)
  assert.ok(point, 'empty level-six heading was not found')
  for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
    await app.send('Input.dispatchMouseEvent', { type, button: 'left', clickCount: 1, ...point })
  }
  await sleep(120)
  const payload = await connectMainInspector(`(async () => {
    const { clipboard, BrowserWindow, ClipboardItem } = require('electron')
    globalThis.__qtextDiagnosticClipboard ??= await Promise.all((await clipboard.read()).map(async (item) => {
      const values = {}
      for (const type of item.types) {
        const value = await item.getType(type)
        values[type] = type === 'electron application/bookmark' ? value : Buffer.from(await value.arrayBuffer()).toString('base64')
      }
      return values
    }))
    await clipboard.write([new ClipboardItem({ 'text/plain': ${JSON.stringify(plain)}, 'text/html': ${JSON.stringify(html)} })])
    const text = await clipboard.readText()
    if (text.length !== 213) throw new Error('clipboard payload length mismatch: ' + text.length)
    BrowserWindow.getAllWindows().find((window) => !window.isDestroyed()).webContents.paste()
    return text.length
  })()`)
  assert.equal(payload, 213)
  const pasted = await waitFor(async () => {
    const state = JSON.parse(await app.evaluate(`JSON.stringify({ doc: globalThis.__hmSourceReprintHarness.liveDoc().toJSON() })`))
    return state.doc.content.some((node) => node.type === 'ordered_list') && state.doc.content.some((node) => node.type === 'code_block') ? state : null
  }, 'pasted ordered list or empty code block did not appear')

  // In hidden background mode, exercise the same main-menu Save command that Ctrl+S invokes.
  await connectMainInspector(`(() => {
    const { Menu, BrowserWindow } = require('electron')
    const fileMenu = Menu.getApplicationMenu().items.find((item) => item.label === 'File')?.submenu
    const save = fileMenu?.items.find((item) => item.label === 'Save')
    if (!save) throw new Error('Save menu item missing')
    const window = BrowserWindow.getAllWindows().find((candidate) => !candidate.isDestroyed())
    save.click(save, window)
    return true
  })()`)
  const saved = await waitFor(async () => {
    const state = JSON.parse(await app.evaluate(`JSON.stringify({
      source: globalThis.__hmSourceReprintHarness.liveSource(),
      doc: globalThis.__hmSourceReprintHarness.liveDoc().toJSON(),
      equivalent: globalThis.__hmSourceReprintHarness.equivalent(globalThis.__hmSourceReprintHarness.liveSource(), globalThis.__hmSourceReprintHarness.liveDoc()),
      toasts: window.__toasts || [],
      syncEvents: globalThis.__hmSourceReprintTrace?.slice(-8) || []
    })`))
    const written = await readFile(file, 'utf8')
    return state.equivalent && written === state.source ? { state, written } : null
  }, 'save did not write the synchronized Markdown')

  assert(pasted.doc.content.some((node) => node.type === 'ordered_list'))
  assert(pasted.doc.content.some((node) => node.type === 'code_block'))
  assert(saved.state.source.includes('1. **A 识别候选标签**'), 'source lost rich clipboard emphasis')
  assert(saved.state.syncEvents.some((event) => event.boundary === 'source-reprint-forced-flush' && event.phase === 'published'), 'save did not publish the forced source reprint')
  assert(!saved.state.toasts.some((message) => /同步|映射|source sync|sync failed/i.test(message)), JSON.stringify(saved.state.toasts))
  assert.equal(saved.written, saved.state.source)
  console.log('PASS exact Slack-like ordered-list + empty-code-block paste, synchronized save, and disk fidelity')
} finally {
  if (app) {
    try {
      await connectMainInspector(`(async () => {
        const { clipboard, ClipboardItem } = require('electron')
        const saved = globalThis.__qtextDiagnosticClipboard || []
        clipboard.clear()
        if (saved.length) await clipboard.write(saved.map((values) => new ClipboardItem(Object.fromEntries(Object.entries(values).map(([type, value]) => [type, type === 'electron application/bookmark' ? value : new Blob([Buffer.from(value, 'base64')], { type })])))))
        return true
      })()`)
    } catch {}
    await stopBuiltElectron(app, { removeProfile: true })
  }
  await rm(root, { recursive: true, force: true })
}
