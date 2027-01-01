// Windows: verify the fonts actually rendering the glyphs, not just CSS names.
import assert from 'node:assert/strict'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { launchBuiltElectron, stopBuiltElectron, enableHiddenFrames } from './lib/electron-test-app.mjs'
import { connectCdp } from './lib/cdp.mjs'
import { waitFor } from './lib/multi-window.mjs'

if (process.platform !== 'win32') {
  console.log('SKIP Windows font fallback')
  process.exit(0)
}
const dir = await mkdtemp(join(tmpdir(), 'qtext-fonts-'))
const file = join(dir, 'fonts.md')
await writeFile(file, '正文ABC\n')
const port = 29100 + process.pid % 200
const options = { profileDir: join(dir, 'profile'), port, settingsWindow: true, appArgs: [file] }
async function verify(app, family = /Microsoft YaHei|微软雅黑/i) {
  await app.send('DOM.enable')
  await app.send('CSS.enable')
  await waitFor(async () => {
    const { result: { root } } = await app.send('DOM.getDocument')
    const { result: { nodeId } } = await app.send('DOM.querySelector', {
      nodeId: root.nodeId, selector: '.hm-pane-left .ProseMirror p'
    })
    if (!nodeId) return false
    const { result: { fonts } } = await app.send('CSS.getPlatformFontsForNode', { nodeId })
    return fonts.some(f => family.test(f.familyName) && f.glyphCount === 2) &&
      fonts.some(f => f.familyName === 'Times New Roman' && f.glyphCount === 3)
  }, `Chinese glyphs in ${family} and Latin glyphs in Times New Roman`)
}
let app = await launchBuiltElectron(options)
try {
  await enableHiddenFrames(app)
  await waitFor(() => app.evaluate(`!!document.querySelector('.hm-pane-left .ProseMirror p')`), 'editor')
  await app.evaluate(`window.api.openSettingsWindow('appearance')`)
  const sw = await connectCdp({ port, match: t => t.url.includes('hmWindow=settings') })
  try {
    await sw.send('Emulation.setFocusEmulationEnabled', { enabled: true })
    await waitFor(() => sw.evaluate(`!!document.querySelector('.settings-font-field')`), 'typography')
    for (const [index, pattern, family] of [
      [1, /^Times New Roman$/],
      [0, /^Arial$/], [0, /^Calibri$/],
      [0, /^宋体$/, /SimSun|宋体/], [0, /^楷体$/, /KaiTi|楷体/],
      [0, /^微软雅黑$/]
    ]) {
      await sw.evaluate(`document.querySelectorAll('.settings-font-field')[${index}].click()`)
      if (family && pattern.test('楷体')) {
        await waitFor(() => sw.evaluate(`document.activeElement.matches('.settings-font-search')`), 'search')
        await sw.send('Input.insertText', { text: '楷体' })
      }
      const option = `[...document.querySelectorAll('.settings-font-option')].find(n => ${pattern}.test(n.textContent))`
      await waitFor(() => sw.evaluate(`Boolean(${option})`), String(pattern))
      await sw.evaluate(`${option}.click()`)
      await waitFor(() => sw.evaluate(`!document.querySelector('.settings-font-menu')`), 'picker closed')
      if (!index) await verify(app, family)
    }
    const prefs = await app.evaluate(`JSON.parse(localStorage.getItem('qtext.settings.v1'))`)
    assert.equal(prefs.fontWriteLatin, 'Times New Roman')
    assert.match(prefs.fontWrite, /^(Microsoft YaHei|微软雅黑)$/i)
  } finally {
    sw.ws.close()
  }
  // Let Chromium flush localStorage before the test helper terminates Electron.
  await new Promise(resolve => setTimeout(resolve, 2400))
  await stopBuiltElectron(app)
  app = await launchBuiltElectron({ ...options, cleanProfile: false })
  await enableHiddenFrames(app)
  await verify(app)
  console.log('PASS Windows mixed fonts: real picker, rendered glyphs and restart')
} finally {
  await stopBuiltElectron(app, { removeProfile: true })
}
