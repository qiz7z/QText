// Clear Ink: check real title-bar hit targets with the sidebar open and closed.
// Navigation must never slide out of view with the document tabs.
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { enableHiddenFrames, launchBuiltElectron, stopBuiltElectron } from './lib/electron-test-app.mjs'
import { pm, waitFor } from './lib/multi-window.mjs'
import { sleep } from './lib/cdp.mjs'

const root = await mkdtemp(join(tmpdir(), 'qtext-ink-'))
const folder = join(root, '工作区')
const name = '一篇标题长到在窄窗口中需要省略显示的文档.md'
const file = join(folder, name)
await mkdir(folder)
await writeFile(file, '# 清墨\n\n一篇短文。\n\n## 清单\n\n- 第一项\n- 第二项\n')
const app = await launchBuiltElectron({
  profileDir: join(root, 'profile'), cleanProfile: false,
  port: 29700 + process.pid % 100, appArgs: ['--tabs', '--lang=zh-CN', folder, file]
})
const ev = app.evaluate
const wait = (expression, label) => waitFor(() => ev(`Boolean(${expression})`), label)
const resize = async (width) => {
  await app.send('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 1, mobile: false })
  await sleep(250)
}
const mouse = (type, point, buttons) => app.send('Input.dispatchMouseEvent', {
  type, ...point, buttons, button: 'left', clickCount: 1
})
const interact = async (selector, dragX) => {
  const point = await ev(`(() => {
    const n = document.querySelector(${JSON.stringify(selector)})
    const r = n.getBoundingClientRect()
    const x = r.left + r.width / 2, y = r.top + r.height / 2
    return n.contains(document.elementFromPoint(x, y)) && { x, y }
  })()`)
  assert.ok(point, `unreachable ${selector}`)
  await mouse('mouseMoved', point, 0)
  await mouse('mousePressed', point, 1)
  if (dragX != null) {
    point.x = dragX
    await mouse('mouseMoved', point, 1)
  }
  await mouse('mouseReleased', point, 0)
  await sleep(220)
}
const checkChrome = async (width) => {
  const state = await ev(`(() => {
    const find = s => document.querySelector(s)
    const box = s => find(s).getBoundingClientRect()
    const controls = document.querySelectorAll('.activity-bar button, .pane-left-resizer, .tree-row.active, .sidebar-head button, .topbar > button, .win-ctrl, .gtk-ctrl, .status-right .status-btn')
    const bar = box('.topbar')
    const paper = box('.pane-center')
    const footer = box('.statusbar')
    const rail = find('.pane-left > :is(.sidebar-panes, .sidebar, .outline, .gsearch)')?.getBoundingClientRect()
    const nav = ['.activity-collapse', '.activity-files', '.activity-outline', '.activity-search', '.activity-settings'].map(s => {
      const n = find(s)
      const r = box(s)
      const onTop = document.querySelectorAll(s).length === 1 && n.closest('.topbar .activity-bar') &&
        r.top >= bar.top && r.bottom <= bar.bottom && getComputedStyle(n).webkitAppRegion === 'no-drag'
      return onTop && r.left
    })
    const blocked = [...controls].filter(n => {
      const r = n.getBoundingClientRect()
      return r.left < 0 || r.right > innerWidth + 0.5 || !n.contains(document.elementFromPoint(r.left + r.width/2, r.top + r.height/2))
    }).map(n => [n.className, n.title, n.getBoundingClientRect().x])
    return {
      blocked, side: box('.pane-left').width, top: bar.left, nav, viewport: innerWidth, barWidth: bar.width,
      paper: paper.toJSON(), footer: footer.toJSON(), rail: rail?.toJSON(),
      editorBottom: box('.editor-area').bottom, gutter: innerHeight - paper.bottom,
      homeRight: box('.activity-home').right, tabsLeft: box('.tabs-scroll').left,
      tabsRight: box('.tabs-scroll').right, newRight: box('.tab-new').right,
      spacerRight: box('.topbar-spacer').right,
      toggle: find('.activity-collapse').getAttribute('aria-expanded'),
      tabWidth: box('.tab.active').width, strip: box('.tabs-scroll').width,
      saved: !!find('.status-dot.ok'), theme: find('.status-theme-label').offsetWidth,
      pathWidth: box('.status-path').width, dirty: !!find('.tab.active .dirty')
    }
  })()`)
  const details = JSON.stringify(state)
  assert.deepEqual(state.blocked, [], details)
  const { paper, footer, rail, gutter } = state
  assert.ok(Math.abs(state.side - width) < 1, details)
  assert.ok(gutter > 0 && Math.abs(state.viewport - paper.right - gutter) < 1, details)
  assert.ok(Math.abs(paper.left - (width || gutter)) < 1, details)
  if (width) {
    assert.ok(Math.abs(rail.left - gutter) < 1 && Math.abs(paper.left - rail.right - gutter) < 1, details)
    assert.equal(rail.bottom, paper.bottom, details)
  }
  for (const edge of ['left', 'right', 'bottom']) assert.equal(footer[edge], paper[edge], details)
  assert.equal(state.editorBottom, footer.top, details)
  assert.equal(state.top, 0, details)
  assert.equal(state.barWidth, state.viewport, details)
  assert.equal(state.toggle, String(width > 0), details)
  assert.ok(state.nav.every(Number.isFinite), details)
  const [toggle, files, outline, search, settings] = state.nav
  assert.ok(state.homeRight <= state.tabsLeft && state.tabsRight <= state.newRight, details)
  assert.ok(state.newRight <= state.spacerRight && state.spacerRight <= toggle, details)
  assert.ok(toggle > state.viewport / 2 && toggle < files && files < outline && outline < search && search < settings, details)
  assert.ok(state.strip >= 90 && state.tabWidth <= state.strip + 1, details)
  assert.ok(state.pathWidth > 20 && state.saved && !state.dirty, details)
  return state
}
try {
  await enableHiddenFrames(app)
  await resize(1360)
  await wait(`document.querySelector('.tree-row.active') && (${pm})?.textContent.includes('一篇短文')`, 'workspace and editor')
  assert.equal(await ev(`document.body.classList.contains('theme-ink')`), true)
  assert.equal(await ev(`document.querySelector('.status-path').textContent`), `工作区 / ${name}`)
  assert.equal((await ev(`document.querySelector('.status-path').title`)).replaceAll('\\', '/'), file.replaceAll('\\', '/'))
  await ev(`window.inkEditor = ${pm}; true`)
  const wide = await checkChrome(264)
  assert.ok(wide.theme > 1)
  await interact('.pane-left-resizer', 120)
  assert.deepEqual((await checkChrome(160)).nav, wide.nav, 'resizing sidebar must not move the toolbar')
  await interact('.pane-left-resizer', 340)
  await resize(720)
  const narrow = await checkChrome(288)
  assert.equal(narrow.theme, 1)
  await interact('.hm-stats .status-btn')
  await wait(`document.querySelector('.hm-stats-pop [data-stat="chars"]')`, 'character counts')
  await interact('.hm-stats-pop [data-stat="chars"]')
  await interact('.hm-stats .status-btn')
  await interact('.status-btn:has(.theme-swatch)')
  await wait(`document.querySelectorAll('.theme-menu .block-menu-item .theme-swatch').length === 7`, 'seven built-in themes')
  await interact('.theme-menu .block-menu-item.active')
  await interact('.activity-collapse')
  await wait(`document.querySelector('.pane-left.collapsed')`, 'closed sidebar')
  assert.deepEqual((await checkChrome(0)).nav, narrow.nav, 'closing sidebar must not move the toolbar')
  await interact('.activity-collapse')
  await checkChrome(288)
  await interact('.activity-outline')
  await wait(`document.querySelector('.outline-item')`, 'outline from title bar')
  await checkChrome(288)
  await interact('.activity-search')
  await wait(`document.querySelector('.gsearch-input')`, 'search from title bar')
  await checkChrome(288)
  await interact('.activity-search')
  await checkChrome(0)
  await interact('.activity-files')
  await wait(`document.querySelector('.tree-row.active')`, 'files from title bar')
  await checkChrome(288)
  assert.equal(await ev(`window.inkEditor === (${pm})`), true, 'sidebar resize and collapse must not remount the editor')
  await interact('.activity-home')
  await wait(`document.querySelector('.welcome-heading')`, 'home')
  assert.equal(await ev(`document.querySelectorAll('.welcome-actions button').length`), 3)
  await wait(`document.querySelector('.recent-item')`, 'recent document')
  await interact('.recent-item')
  await wait(`(${pm})?.textContent.includes('一篇短文')`, 'resume from home')
  await resize(1360)
  await interact('.activity-settings')
  await wait(`document.querySelector('.settings-section-name')`, 'settings heading')
  await interact('.settings-nav-item:not(.active)')
  await wait(`document.querySelector('.settings-section-name').textContent === document.querySelector('.settings-nav-item.active').textContent`, 'settings heading matches section')
  const count = await ev(`document.querySelectorAll('.tab').length`)
  await interact('.tab-new')
  await wait(`document.querySelectorAll('.tab').length > ${count} && (${pm})?.textContent === ''`, 'new document from tab bar')
  console.log('PASS Clear Ink: fixed right-side title-bar commands, sidebar toggle and resizing, narrow window, tab strip, status, home and settings')
} finally {
  await stopBuiltElectron(app, { removeProfile: true })
}
