import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { launchBuiltElectron, stopBuiltElectron } from './lib/electron-test-app.mjs'
import { sleep } from './lib/cdp.mjs'
import { pressKey } from './lib/human-input.mjs'

const root = await mkdtemp(join(tmpdir(), 'qtext-heading-shortcut-'))
const file = join(root, 'doc.md')
const port = 29700 + process.pid % 100
let app

const editor = "[...document.querySelectorAll('.ProseMirror')].find(node => node.offsetParent)"
const mod = process.platform === 'darwin' ? 4 : 2
const waitFor = async (check, message, attempts = 80) => {
  for (let i = 0; i < attempts; i += 1) {
    const value = await check()
    if (value) return value
    await sleep(100)
  }
  throw new Error(message)
}
const activeTag = () => app.evaluate(`(() => {
  const root = ${editor}
  const block = [...(root?.children || [])].find((node) => node.textContent === '快捷键标题')
  return block?.tagName.toLowerCase() || null
})()`)
const shortcut = async (digit, expectedTag) => {
  await pressKey((...args) => app.send(...args), {
    key: digit,
    code: `Digit${digit}`,
    modifiers: mod
  })
  await waitFor(() => activeTag().then((tag) => tag === expectedTag),
    `Mod+${digit} did not produce ${expectedTag}`)
}

try {
  await writeFile(file, '快捷键标题\n', 'utf8')
  app = await launchBuiltElectron({
    profileDir: join(root, 'profile'),
    port,
    appArgs: [file]
  })
  await waitFor(() => activeTag().then((tag) => tag === 'p'), 'paragraph did not render')
  await app.evaluate(`(() => {
    const root = ${editor}
    const paragraph = [...root.children].find((node) => node.textContent === '快捷键标题')
    root.focus()
    getSelection().collapse(paragraph.firstChild, paragraph.firstChild.length)
  })()`)

  await shortcut('1', 'h1')
  await shortcut('1', 'p')
  await shortcut('2', 'h2')
  await shortcut('2', 'p')
  await shortcut('2', 'h2')
  await shortcut('1', 'h1')
  await shortcut('0', 'p')

  console.log('PASS heading shortcut toggle: same-level H1/H2 return to paragraph; other heading levels and Mod+0 keep working')
} finally {
  if (app) await stopBuiltElectron(app)
  await rm(root, { recursive: true, force: true })
}