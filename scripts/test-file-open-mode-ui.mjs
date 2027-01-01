// Real desktop windows in an isolated profile; no native keyboard focus.
import assert from 'node:assert/strict'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { enableHiddenFrames, stopBuiltElectron } from './lib/electron-test-app.mjs'
import { connectCdp, sleep } from './lib/cdp.mjs'
import { launchWindows, pm, pageTargets, secondaryCount, waitFor, secondaryWith, titles, activeTitle, ready, confirmStub } from './lib/multi-window.mjs'
import { typeTextLikeUser } from './lib/human-input.mjs'

const dir = await mkdtemp(join(tmpdir(), 'qtext-file-open-mode-'))
const profile = join(dir, 'profile')
const file = (name) => join(dir, `${name}.md`)
for (const name of ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']) await writeFile(file(name), `# ${name}\n\nDocument ${name}\n`)
let app
const launch = async (...paths) => {
  app = await launchWindows(profile, paths, { settingsWindow: true })
  await enableHiddenFrames(app)
  await ready(app)
}
const openInside = (path, cdp = app) => cdp.evaluate(`window.dispatchEvent(new CustomEvent('hm:open-document', { detail: { path: ${JSON.stringify(path)} } }))`)
const openOutside = (...paths) => app.mainEval(`(() => {
  const { app } = require('electron')
  app.emit('second-instance', {}, [process.execPath, ...${JSON.stringify(paths)}], process.cwd())
  return true
})()`)
const active = (name, cdp = app) => waitFor(async () => (await activeTitle(cdp)) === `${name}.md`, `active ${name}`)
const openSettings = async () => {
  await app.evaluate(`document.querySelector('.topbar .activity-settings[aria-label="设置"], .topbar .activity-settings[aria-label="Settings"]').click()`)
  const target = await waitFor(async () => (await pageTargets(app.port)).find((p) => p.url.includes('hmWindow=settings')), 'settings page')
  const sw = await connectCdp({ port: app.port, match: (p) => p.id === target.id })
  await waitFor(() => sw.evaluate(`Boolean(document.querySelector('.settings-nav-item'))`), 'settings nav')
  await sw.evaluate(`[...document.querySelectorAll('.settings-nav-item')].find((n) => /^(General|通用)$/i.test(n.textContent.trim())).click()`)
  await waitFor(() => sw.evaluate(`!!document.querySelector('[data-setting="file-open-mode"]')`), 'mode control')
  return sw
}
const mode = () => app.evaluate(`JSON.parse(localStorage.getItem('qtext.settings.v1')).fileOpenMode`)
const selectMode = async (sw, next) => {
  await sw.evaluate(`document.querySelector('[data-setting="file-open-mode"] [value="${next}"]').click()`)
  await waitFor(async () => (await mode()) === next, `saved ${next}`)
  await sleep(150)
}
const quit = async () => {
  await app.mainEval(`require('electron').app.quit(); true`)
  await waitFor(() => app.child.exitCode != null, 'normal quit', 12000)
  await stopBuiltElectron(app)
  app = null
}
try {
  await launch(file('A'), file('B'), file('B'))
  await active('A')
  const b = await secondaryWith(app.port, 'B.md')
  await ready(b)
  assert.equal(await mode(), 'smart')
  assert.deepEqual(await titles(app), ['A.md'])
  await openInside(file('C'))
  await active('C')
  await openOutside(file('D'))
  await openOutside(file('D'))
  await ready(await secondaryWith(app.port, 'D.md'))
  await openInside(process.platform === 'win32' ? file('B').toLowerCase().replaceAll('\\', '/') : file('B'))
  await openOutside(file('A'))
  await active('A')
  await waitFor(() => app.evaluate(`JSON.parse(localStorage.getItem('minimd.session.v1') || '{}').recents?.some((r) => r.name === 'D.md')`), 'recent from a secondary')
  assert.deepEqual(await titles(b), ['B.md'])
  assert.deepEqual(await titles(app), ['A.md', 'C.md'])
  assert.equal(await secondaryCount(app.port), 2)
  console.log('PASS smart: cold launch, repeated OS opens, internal tabs, cross-window identity and recents')

  const sw = await openSettings()
  await selectMode(sw, 'tabs')
  await openOutside(file('E'))
  await active('E')
  await openInside(file('F'))
  await active('F')
  assert.equal(await secondaryCount(app.port), 2)
  await selectMode(sw, 'windows')
  await openInside(file('G'), b)
  await ready(await secondaryWith(app.port, 'G.md'))
  await openOutside(file('H'))
  await ready(await secondaryWith(app.port, 'H.md'))
  assert.deepEqual(await titles(app), ['A.md', 'C.md', 'E.md', 'F.md'])
  assert.deepEqual(await titles(b), ['B.md'])
  assert.equal(await secondaryCount(app.port), 4)
  console.log('PASS live mode changes: tabs and separate windows from main and secondary')
  await quit()

  await launch(file('B'))
  await ready(await secondaryWith(app.port, 'B.md'))
  await ready(await secondaryWith(app.port, 'H.md'))
  assert.equal(await mode(), 'windows')
  assert.deepEqual(await titles(app), ['A.md', 'C.md', 'E.md', 'F.md'])
  assert.equal(await secondaryCount(app.port), 4, 'restore did not redistribute the tabs')
  console.log('PASS persisted preference and window layout; explicit launch path reuses its restored window')

  const sw2 = await openSettings()
  await sw2.evaluate(`[...document.querySelectorAll('button[role="switch"]')].find((n) => /restore previous documents|恢复上次打开的文档/i.test(n.getAttribute('aria-label') || '')).click()`)
  await waitFor(() => app.evaluate(`JSON.parse(localStorage.getItem('qtext.settings.v1')).restoreSession === false`), 'restore off')
  await app.evaluate(`(${pm}).focus()`)
  await typeTextLikeUser(app.send, '保留')
  await waitFor(() => app.evaluate(`!!document.querySelector('.tab.active .tab-close.dirty')`), 'edited document')
  await confirmStub(app, false)
  await app.evaluate(`window.api.windowClose()`)
  await waitFor(() => app.evaluate(`window.__confirms.length === 1 && !document.querySelector('.hm-close-prompt')`), 'cancel close')
  assert.equal((await titles(app)).length, 4)
  await confirmStub(app, true)
  await app.evaluate(`window.api.windowClose()`)
  await waitFor(async () => !(await titles(app)).length, 'close only main documents')
  assert.equal(await secondaryCount(app.port), 4)
  await openOutside(file('A'))
  await active('A')
  assert.deepEqual(await titles(app), ['A.md'])
  await quit()
  await launch(file('C'))
  await active('C')
  assert.equal(await secondaryCount(app.port), 0)
  assert.deepEqual(await titles(app), ['C.md'])
  console.log('PASS cancel/confirm independent close, reuse the workspace and disable session restore')
  await openInside(file('E'))
  const last = await secondaryWith(app.port, 'E.md')
  await ready(last)
  await app.evaluate(`window.api.windowClose()`)
  await waitFor(async () => !(await titles(app)).length, 'close first window')
  await last.evaluate(`window.api.windowClose()`).catch((error) => {
    if (!/CDP connection closed/.test(String(error))) throw error
  })
  if (process.platform === 'darwin') {
    await waitFor(async () => !(await pageTargets(app.port)).length, 'last macOS window closed')
  } else {
    await waitFor(() => app.child.exitCode === 0, 'no abandoned hidden process')
  }
  console.log('PASS closing the last window also closes the hidden workspace host')
} finally {
  if (app) await stopBuiltElectron(app, { removeProfile: true })
}
