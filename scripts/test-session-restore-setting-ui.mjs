import assert from 'node:assert/strict'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { enableHiddenFrames, launchBuiltElectron, stopBuiltElectron } from './lib/electron-test-app.mjs'
import { sleep } from './lib/cdp.mjs'

const normalClose = process.argv.includes('--normal-close')
const rapid = process.argv.includes('--rapid')
const root = await mkdtemp(join(tmpdir(), 'qtext-session-restore-setting-'))
const profile = join(root, 'profile')
const restoredFile = join(root, 'should-not-restore.md')
const explicitFile = join(root, 'explicit-open.md')
const port = 9820 + (process.pid % 70)
let app = null

const waitFor = async (check, message, attempts = 50) => {
  for (let index = 0; index < attempts; index += 1) {
    const value = await check()
    if (value) return value
    await sleep(100)
  }
  throw new Error(message)
}

const launch = async (appArgs = [], cleanProfile = false) => {
  app = await launchBuiltElectron({ profileDir: profile, port, cleanProfile, appArgs })
  await enableHiddenFrames(app)
}
const stop = async () => {
  await stopBuiltElectron(app, { removeProfile: false })
  app = null
}

try {
  await writeFile(restoredFile, '# SHOULD_NOT_RESTORE_98\n', 'utf8')
  await writeFile(explicitFile, '# EXPLICIT_OPEN_98\n', 'utf8')

  await launch([restoredFile], true)
  await waitFor(
    () => app.evaluate(`document.body.textContent.includes('SHOULD_NOT_RESTORE_98')`),
    'initial startup file did not become active before opening settings'
  )
  const disabled = await app.evaluate(`(async () => {
    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
    const visible = (node) => Boolean(node?.offsetParent)
    const text = (node) => node?.textContent?.replace(/\\s+/g, ' ').trim() || ''
    const settingsButton = [...document.querySelectorAll('button')]
      .find((node) => visible(node) && /settings|设置/i.test(node.title || text(node)))
    settingsButton?.click()
    await sleep(250)
    const general = [...document.querySelectorAll('button')]
      .find((node) => visible(node) && /^(general|通用)$/i.test(text(node)))
    general?.click()
    await sleep(180)
    const toggle = [...document.querySelectorAll('button[role="switch"]')]
      .find((node) => visible(node) && /restore previous documents|恢复上次打开的文档/i.test(node.getAttribute('aria-label') || ''))
    toggle?.click()
    if (${rapid}) {
      await sleep(50)
      toggle?.click()
      await sleep(50)
      toggle?.click()
    }
    await sleep(${normalClose ? 0 : 350})
    return {
      found: Boolean(settingsButton && general && toggle),
      value: JSON.parse(localStorage.getItem('qtext.settings.v1') || '{}').restoreSession
    }
  })()`)
  assert.deepEqual(disabled, { found: true, value: false })
  if (normalClose) {
    await app.evaluate('window.api.windowClose(); true').catch((error) => {
      if (!/connection closed/i.test(error.message)) throw error
    })
    await waitFor(() => process.platform === 'darwin'
      ? app.ws.readyState === WebSocket.CLOSED
      : app.child.exitCode != null || app.child.signalCode != null, 'normal window close did not finish')
  } else {
    // SIGTERM is a graceful app quit on macOS; use an actual forced exit in
    // the crash case on every platform. Only this test's child is terminated.
    app.child.kill('SIGKILL')
    await waitFor(() => app.child.exitCode != null || app.child.signalCode != null, 'forced process exit did not finish')
  }
  await stop()

  await launch()
  await sleep(700)
  const skipped = await app.evaluate(`(() => ({
    restored: document.body.textContent.includes('SHOULD_NOT_RESTORE_98'),
    setting: JSON.parse(localStorage.getItem('qtext.settings.v1') || '{}').restoreSession
  }))()`)
  assert.deepEqual(skipped, { restored: false, setting: false })
  await stop()

  await launch([explicitFile])
  await waitFor(
    () => app.evaluate(`document.body.textContent.includes('EXPLICIT_OPEN_98')`),
    'explicit startup file was blocked when session restore was disabled'
  )
  assert.equal(await app.evaluate(`JSON.parse(localStorage.getItem('qtext.settings.v1') || '{}').restoreSession`), false)
  console.log('PASS session restore setting UI: ' + (normalClose ? 'immediate normal close' : rapid ? 'rapid toggles, force-stop at 350ms' : 'force-stop at 350ms') + ', opt-out persists and explicit files still open')
} finally {
  if (app) await stop()
  console.log('ARTIFACTS', root)
}
