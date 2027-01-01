// Background-only Electron fixtures shared by tab transfer and file routing.
import { launchBuiltElectron } from './electron-test-app.mjs'
import { connectCdp, sleep } from './cdp.mjs'

const pm = `[...document.querySelectorAll('.ProseMirror')].find((n) => n.offsetParent)`

async function launchWindows(profileDir, paths, { settingsWindow = false } = {}) {
  const inspectPort = 9300 + Math.floor(Math.random() * 150)
  const port = 9500 + Math.floor(Math.random() * 200)
  const app = await launchBuiltElectron({ profileDir, settingsWindow, cleanProfile: false, port, appArgs: [...paths, '--qtext-input-trace', `--inspect=${inspectPort}`] })
  app.port = port
  app.mainEval = async (expression) => {
    const [target] = await (await fetch(`http://127.0.0.1:${inspectPort}/json/list`)).json()
    const ws = new WebSocket(target.webSocketDebuggerUrl)
    await new Promise((resolve) => ws.addEventListener('open', resolve, { once: true }))
    const reply = await new Promise((resolve) => {
      ws.addEventListener('message', (message) => { const data = JSON.parse(message.data); if (data.id === 1) resolve(data) })
      ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, includeCommandLineAPI: true, awaitPromise: true, returnByValue: true } }))
    })
    ws.close()
    if (reply.result?.exceptionDetails) throw new Error(reply.result.exceptionDetails.exception?.description || 'main eval failed')
    return reply.result?.result?.value
  }
  return app
}

const pageTargets = async (port) => (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).filter((t) => t.type === 'page')
const secondaryCount = async (port) => (await pageTargets(port)).filter((t) => t.url.includes('hmWindow=secondary')).length
async function waitFor(fn, label, ms = 8000) {
  const end = Date.now() + ms
  let last
  while (Date.now() < end) {
    last = await fn()
    if (last) return last
    await sleep(150)
  }
  throw new Error(`timed out: ${label} (last: ${JSON.stringify(last)})`)
}
// Connect to the newest secondary window whose tab titles include `title`.
async function secondaryWith(port, title) {
  return waitFor(async () => {
    for (const target of (await pageTargets(port)).filter((t) => t.url.includes('hmWindow=secondary'))) {
      const cdp = await connectCdp({ port, attempts: 4, match: (t) => t.id === target.id })
      const titles = await cdp.evaluate(`[...document.querySelectorAll('.tab .tab-title')].map((n) => n.textContent)`).catch(() => [])
      if (titles.includes(title)) return Object.assign(cdp, { targetId: target.id })
      cdp.ws.close()
    }
    return null
  }, `secondary window with ${title}`)
}
// (A fresh profile also opens the onboarding document; not part of the test.)
const titles = (cdp) => cdp.evaluate(`[...document.querySelectorAll('.tab .tab-title')].map((n) => n.textContent).filter((t) => !/欢迎|Welcome/.test(t))`)
const activeTitle = (cdp) => cdp.evaluate(`document.querySelector('.tab.active .tab-title')?.textContent || null`)
const ready = (cdp) => waitFor(() => cdp.evaluate(`Boolean((${pm})?.pmViewDesc) || Boolean(document.querySelector('.source-editor textarea, textarea.source-editor'))`), 'editor ready', 15000)

const confirmStub = (cdp, answer = true) => cdp.evaluate(`(() => {
  window.__confirms = []
  window.confirm = (m) => { window.__confirms.push(String(m)); return ${answer} }
  window.__closeObserver?.disconnect()
  window.__closeObserver = new MutationObserver(() => {
    const dialog = document.querySelector('.hm-close-prompt[open]')
    if (!dialog) return
    const action = window.confirm(dialog.textContent) ? 'discard' : 'cancel'
    dialog.querySelector('[data-action=' + action + ']').click()
  })
  window.__closeObserver.observe(document.body, { childList: true, subtree: true })
  return true
})()`)

export { launchWindows, pm, pageTargets, secondaryCount, waitFor, secondaryWith, titles, activeTitle, ready, confirmStub }
