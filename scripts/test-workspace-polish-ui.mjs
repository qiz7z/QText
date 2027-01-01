import assert from 'node:assert/strict'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { launchWindows, ready, waitFor, pm } from './lib/multi-window.mjs'
import { enableHiddenFrames, stopBuiltElectron } from './lib/electron-test-app.mjs'
import { typeTextLikeUser, pressKey } from './lib/human-input.mjs'
import { sleep } from './lib/cdp.mjs'

const root = await mkdtemp(join(tmpdir(), 'qtext-polish-'))
const files = ['设计笔记', '功能计划', '一份名字较长的文档用于检查小窗口布局'].map((n) => join(root, n + '.md'))
for (const f of files) await writeFile(f, '# 写作，回到内容本身\n\n让工具保持安静，让思路自然展开。\n\n## 下一步计划\n\n- 完善文档导航\n- 统一窗口交互\n- 保持清晰的阅读层次\n\n> 精致不是装饰更多，而是减少干扰。\n')
const app = await launchWindows(join(root, 'profile'), ['--tabs', ...files])
const screenshots = process.env.QTEXT_PREVIEW_DIR
const shot = async (name) => {
  if (!screenshots) return
  const image = await app.send('Page.captureScreenshot', { format: 'png' })
  await writeFile(join(screenshots, name + '.png'), Buffer.from(image.result.data, 'base64'))
}
try {
  await enableHiddenFrames(app)
  await ready(app)
  await app.send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 800, deviceScaleFactor: 1, mobile: false })
  await sleep(300)
  const radii = await app.evaluate(`({
    button:getComputedStyle(document.querySelector('.activity-settings')).borderRadius,
    tab:getComputedStyle(document.querySelector('.tab.active')).borderRadius,
    editorFilter:getComputedStyle((${pm})).backdropFilter
  })`)
  assert.deepEqual(radii, { button: '9px', tab: '11px', editorFilter: 'none' })
  await shot('workspace-light')
  await app.evaluate(`(${pm}).focus()`)
  await typeTextLikeUser((...args) => app.send(...args), '修改')
  for (const dark of [false, true]) {
    if (dark) {
      await app.mainEval(`require('electron').BrowserWindow.getAllWindows()[0].webContents.send('menu','toggleTheme'); true`)
      await waitFor(() => app.evaluate(`document.body.classList.contains('dark')`), 'dark theme')
    }
    for (const width of [1200, 720]) {
      await app.send('Emulation.setDeviceMetricsOverride', { width, height: width === 720 ? 520 : 800, deviceScaleFactor: 1, mobile: false })
      await app.evaluate(`document.querySelector('.tab.active .tab-close').click()`)
      await waitFor(() => app.evaluate(`!!document.querySelector('.hm-close-prompt[open]')`), 'close dialog')
      const state = await app.evaluate(`(() => {
        const d = document.querySelector('.hm-close-prompt'), r = d.getBoundingClientRect(), s = getComputedStyle(d)
        return { inside:r.left>=0 && r.top>=0 && r.right<=innerWidth && r.bottom<=innerHeight,
          radius:s.borderRadius, background:s.backgroundColor,
          buttons:[...d.querySelectorAll('button')].every(b=>b.getBoundingClientRect().height>=32),
          cancel:document.activeElement?.dataset.action==='cancel',
          described:!!document.getElementById(d.getAttribute('aria-describedby')) }
      })()`)
      assert.ok(state.inside && state.buttons && state.cancel && state.described, JSON.stringify(state))
      assert.equal(state.radius, '16px')
      assert.ok(!state.background.startsWith('rgba'), 'critical dialog remains opaque')
      await shot(`dialog-${dark ? 'dark' : 'light'}-${width}`)
      await pressKey((...args) => app.send(...args), { key: 'Escape' })
      await waitFor(() => app.evaluate(`!document.querySelector('.hm-close-prompt')`), 'Escape closes dialog')
    }
  }
  await app.send('Emulation.setEmulatedMedia', { features: [{ name:'prefers-reduced-transparency',value:'reduce' },{name:'prefers-reduced-motion',value:'reduce'}] })
  await app.evaluate(`document.querySelector('.tab.active .tab-close').click()`)
  await waitFor(() => app.evaluate(`!!document.querySelector('.hm-close-prompt[open]')`), 'accessible dialog')
  assert.equal(await app.evaluate(`getComputedStyle(document.querySelector('.hm-close-prompt'),'::backdrop').backdropFilter`), 'none')
  assert.equal(await app.evaluate(`getComputedStyle(document.querySelector('.hm-close-prompt button')).transitionDuration`), '0s')
  console.log('PASS workspace polish: unified radii; light/dark; 1200/720 widths; modal bounds, focus, opaque surface and reduced effects')
} finally {
  await stopBuiltElectron(app)
}
