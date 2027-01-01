import assert from 'node:assert/strict'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { enableHiddenFrames, launchBuiltElectron, stopBuiltElectron } from './lib/electron-test-app.mjs'
import { sleep } from './lib/cdp.mjs'
import { pm, waitFor } from './lib/multi-window.mjs'
import { pressKey } from './lib/human-input.mjs'

const root = await mkdtemp(join(tmpdir(), 'qtext-floating-style-'))
const file = join(root, 'headings.md')
await writeFile(file, '# Document\n\n' + Array.from({ length: 180 }, (_, i) =>
  `## Section ${i}\n\n${'Body paragraph. '.repeat(35)}\n\n`).join(''))
const app = await launchBuiltElectron({ profileDir: join(root, 'profile'), port: 29500 + process.pid % 90, appArgs: [file] })
const events = []
let completed
app.ws.addEventListener('message', event => {
  const message = JSON.parse(event.data)
  if (message.method === 'Tracing.dataCollected') events.push(...message.params.value)
  if (message.method === 'Tracing.tracingComplete') completed?.()
})
try {
  await enableHiddenFrames(app)
  await waitFor(() => app.evaluate(`(${pm})?.querySelectorAll('h2').length === 180 && document.querySelectorAll('.floating-outline-item').length === 181`), 'floating outline mounted')
  await sleep(800)
  await app.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 450, y: 140 })
  await app.send('Tracing.start', { categories: 'devtools.timeline,disabled-by-default-devtools.timeline.invalidationTracking', transferMode: 'ReportEvents' })
  for (const index of [5, 15, 30, 50, 75, 99]) {
    await app.evaluate(`(() => {
      const editor = ${pm}, host = editor.closest('.editor-scroll'), heading = editor.querySelectorAll('h2')[${index}]
      host.scrollTop = heading.getBoundingClientRect().top - host.getBoundingClientRect().top + host.scrollTop - 70
    })()`)
    await waitFor(() => app.evaluate(`document.querySelector('.floating-outline-item.active')?.title === 'Section ${index}'`), 'active floating heading ' + index)
    await sleep(120)
  }
  const done = new Promise(resolve => { completed = resolve })
  await app.send('Tracing.end')
  await done
  const invalidations = events.filter(event => event.name === 'StyleRecalcInvalidationTracking' && /^BUTTON class='floating-outline-item/.test(event.args?.data?.nodeName || ''))
  const nodes = new Set(invalidations.map(event => event.args.data.nodeId))
  console.log('floating outline restyled item nodes', nodes.size, 'events', invalidations.length)
  assert.ok(nodes.size <= 20, 'six active changes must not restyle the entire hidden 181-row chapter list: ' + nodes.size)
  const width = () => app.evaluate(`document.querySelector('.floating-outline-panel').getBoundingClientRect().width`)
  assert.equal(await width(), 0, 'pointer outside keeps the panel collapsed')
  const point = await app.evaluate(`(() => { const r = document.querySelector('.floating-outline-dots').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })()`)
  await app.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point })
  await waitFor(async () => await width() > 220, 'hover opens floating chapters')
  await app.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 450, y: 140 })
  await waitFor(async () => await width() === 0, 'leaving hover closes floating chapters')
  await app.evaluate(`document.querySelector('.floating-outline-dot').focus()`)
  await pressKey((...args) => app.send(...args), { key: 'Tab' })
  await waitFor(async () => await width() > 220, 'keyboard focus opens floating chapters')
  assert.equal(await app.evaluate(`document.activeElement.closest('.floating-outline') != null`), true)
  await app.evaluate(`(${pm}).focus()`)
  await waitFor(async () => await width() === 0, 'returning focus to the document closes floating chapters')
  console.log('PASS bounded hidden floating-outline style invalidation, hover and keyboard focus')
} finally {
  await stopBuiltElectron(app)
}
