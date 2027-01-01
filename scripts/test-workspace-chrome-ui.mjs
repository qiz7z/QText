// Desktop regression checks in an isolated, hidden window.
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { enableHiddenFrames, launchBuiltElectron, stopBuiltElectron } from './lib/electron-test-app.mjs'
import { pressKey, typeTextLikeUser } from './lib/human-input.mjs'
import { waitFor } from './lib/multi-window.mjs'
import { sleep } from './lib/cdp.mjs'

const root = await mkdtemp(join(tmpdir(), 'qtext-chrome-'))
const profileDir = join(root, 'profile')
const folder = join(root, '笔记')
await mkdir(folder)
const left = join(folder, '左栏.md')
const right = join(folder, '右栏.md')
await writeFile(left, 'Left\n')
await writeFile(right, 'Right\n')
const app = await launchBuiltElectron({
  profileDir, cleanProfile: false, port: 29600 + process.pid % 100,
  appArgs: ['--tabs', '--lang=zh-CN', folder, left, right]
})
const { evaluate, send } = app
const wait = expression => waitFor(() => evaluate(`Boolean(${expression})`), expression)
const resize = async (width, height) => {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
  await sleep(250)
}
const hitPoint = async selector => {
  const point = await evaluate(`(() => {
    const node = document.querySelector(${JSON.stringify(selector)})
    const r = node.getBoundingClientRect()
    const x = r.left + r.width / 2, y = r.top + r.height / 2
    return node.contains(document.elementFromPoint(x, y)) && { x, y }
  })()`)
  assert.ok(point, `unreachable: ${selector}`)
  return point
}
const click = async (selector, button = 'left') => {
  const point = await hitPoint(selector)
  for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
    await send('Input.dispatchMouseEvent', { type, ...point, button, clickCount: 1 })
  }
  await sleep(200)
}

async function checkSplit() {
  await evaluate(`[...document.querySelectorAll('.tab')].find(n => n.textContent.includes('左栏.md')).click()`)
  await wait(`document.querySelector('.tab.active')?.textContent.includes('左栏.md')`)
  await click('.tab[title$="右栏.md"]', 'right')
  await wait(`document.querySelector('.tab-menu-item')`)
  await evaluate(`[...document.querySelectorAll('.tab-menu-item')].find(n => /分屏/.test(n.textContent)).click()`)
  await wait(`document.querySelector('.hm-pane-right .ProseMirror p') && document.querySelector('.hm-pane-left .ProseMirror p')`)
  const check = async (path, dirty, count) => {
    await wait(`document.querySelector('.status-count-label')?.textContent === '${count} 字符'`)
    const state = await evaluate(`({
      path: document.querySelector('.status-path').title,
      modified: !!document.querySelector('.status-dot.mod'),
      save: !!document.querySelector('.hm-save-fab')
    })`)
    assert.deepEqual(state, { path, modified: dirty, save: dirty })
  }
  await click('.hm-pane-right .ProseMirror p')
  await check(right, false, 5)
  await pressKey(send, { key: 'End' })
  await typeTextLikeUser(send, 'ABC')
  await check(right, true, 8)
  await click('.hm-pane-left .ProseMirror p')
  await check(left, false, 4)
  await click('.hm-pane-right .ProseMirror p')
  await check(right, true, 8)
  await click('.hm-save-fab')
  await wait(`document.querySelector('.status-dot.ok')`)
  await check(right, false, 8)
  assert.equal(await readFile(right, 'utf8'), 'RightABC\n')
  assert.equal(await readFile(left, 'utf8'), 'Left\n')
  await click('.hm-split-close')
  await check(left, false, 4)
  console.log('PASS split: path, saved state, counts, save target and closing the right pane')
}

// The top and bottom controls must both be reachable without scrolling the document.
async function checkPanel(selector, first, last) {
  await wait(`document.querySelector('${selector} ${last}')`)
  const measure = () => evaluate(`(() => {
    const panel = document.querySelector('${selector}')
    const rect = panel.getBoundingClientRect()
    return {
      top: rect.top, bottom: rect.bottom, overflow: getComputedStyle(panel).overflowY,
      header: document.querySelector('.topbar').getBoundingClientRect().bottom,
      footer: document.querySelector('.statusbar').getBoundingClientRect().top,
      range: panel.scrollHeight - panel.clientHeight,
      documentTop: document.querySelector('.editor-scroll:not([style*="display: none"])').scrollTop
    }
  })()`)
  const before = await measure()
  assert.ok(before.top >= before.header && before.bottom <= before.footer, JSON.stringify(before))
  assert.equal(before.overflow, 'auto')
  assert.ok(before.range > 0, JSON.stringify(before))
  await wait(`document.querySelector('${selector} ${first}').getBoundingClientRect().top >= 0`)
  const point = await hitPoint(`${selector} ${first}`)
  await send('Input.dispatchMouseEvent', { type: 'mouseWheel', ...point, deltaX: 0, deltaY: before.range + 300 })
  await wait(`document.querySelector('${selector}').scrollTop >= ${before.range - 1}`)
  assert.equal((await measure()).documentTop, before.documentTop)
  await click(`${selector} ${last}`)
}

async function checkLayout() {
  await resize(720, 480)
  await click('.hm-layout .status-btn')
  await checkPanel('.hm-layout-pop', '.hm-seg-item', '.hm-adjust-group:last-child .hm-seg-item:last-child')
  await wait(`document.querySelector('.hm-layout-pop .hm-adjust-group:last-child .hm-seg-item:last-child.active')`)
  await resize(1360, 860)
  assert.ok(await evaluate(`(() => {
    const p = document.querySelector('.hm-layout-pop')
    return p.scrollHeight === p.clientHeight && p.scrollTop === 0
  })()`))
  await click('.hm-layout .status-btn')
  console.log('PASS layout: reachable font size, scroll to page width, expand without clipping')
}

async function checkThemes() {
  const dir = join(profileDir, 'themes')
  await mkdir(dir, { recursive: true })
  for (let i = 0; i < 12; i++) {
    const name = i === 0 ? 'LongThemeName'.repeat(6) : '写作主题' + i
    await writeFile(join(dir, name + '.css'), '/* test theme */\n')
  }
  await resize(720, 480)
  const toggle = '.status-btn:has(.theme-swatch)'
  await click(toggle)
  await wait(`document.querySelectorAll('.theme-menu .theme-swatch-custom').length === 12`)
  assert.ok(await evaluate(`(() => {
    const menu = document.querySelector('.theme-menu')
    return menu.scrollWidth === menu.clientWidth && menu.getBoundingClientRect().left >= 0
  })()`))
  await checkPanel('.theme-menu', '.block-menu-item:first-child', '.block-menu-item:has(.theme-swatch-custom):has(+ .theme-menu-sep)')
  await wait(`!document.querySelector('.theme-menu')`)
  await click(toggle)
  await wait(`document.querySelector('.theme-menu .active .theme-swatch-custom')`)
  await click('.theme-menu .block-menu-item:first-child')
  await wait(`!document.querySelector('.theme-menu')`)
  console.log('PASS themes: long names, scroll to last custom theme, switch back to built-in')
}

async function checkTabs() {
  const names = Array.from({ length: 5 }, (_, i) => `旅行手记与沿途的生活片段和观察记录-${i}.md`)
  for (const name of names) {
    const path = join(folder, name)
    await writeFile(path, 'Notes\n')
    await evaluate(`window.dispatchEvent(new CustomEvent('hm:open-document', { detail: { path: ${JSON.stringify(path)} } }))`)
    await wait(`document.querySelector('.tab.active .tab-title')?.textContent === '${name}'`)
  }
  const visible = async (name) => {
    const tab = await evaluate(`(() => {
      const current = document.querySelector('.tab.active:not(.split-peer)')
      const r = current.getBoundingClientRect()
      const strip = document.querySelector('.tabs-scroll').getBoundingClientRect()
      const close = current.querySelector('.tab-close')
      const b = close.getBoundingClientRect()
      return {
        name: current.querySelector('.tab-title').textContent,
        fits: r.left >= strip.left - 1 && r.right <= strip.right + 1,
        reachable: close.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2))
      }
    })()`)
    assert.deepEqual(tab, { name, fits: true, reachable: true })
  }
  for (const width of [1440, 1025, 901, 900, 720]) {
    await resize(width, 680)
    await visible(names.at(-1))
  }
  await evaluate(`document.querySelector('.tabs-scroll').scrollLeft = 0`)
  await sleep(250)
  assert.equal(await evaluate(`document.querySelector('.tabs-scroll').scrollLeft`), 0)
  // The first-run welcome tab can precede the first document.
  await evaluate(`document.querySelector('.tab[title$="左栏.md"]').scrollIntoView({ inline: 'nearest' })`)
  await click('.tab[title$="左栏.md"]', 'right')
  await wait(`document.querySelector('.tab-menu-item')`)
  await evaluate(`[...document.querySelectorAll('.tab-menu-item')].find(n => /分屏/.test(n.textContent)).click()`)
  await wait(`document.querySelector('.hm-pane-right .ProseMirror p')`)
  await click('.hm-pane-right .ProseMirror p')
  await visible('左栏.md')
  await click('.hm-pane-left .ProseMirror p')
  await visible(names.at(-1))
  await click('.hm-split-close')
  console.log('PASS tabs: long titles, resize across breakpoints, manual scrolling and split focus')
}

try {
  await enableHiddenFrames(app)
  await resize(1360, 860)
  await wait(`[...document.querySelectorAll('.tab-title')].some(n => n.textContent === '右栏.md')`)
  await checkSplit()
  await checkLayout()
  await checkTabs()
  await checkThemes()
} finally {
  await stopBuiltElectron(app, { removeProfile: true })
}
