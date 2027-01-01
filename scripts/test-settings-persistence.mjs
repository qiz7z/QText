import assert from 'node:assert/strict'
import { saveSettings, SETTINGS_KEY } from '../src/renderer/src/settings.js'

const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window')
const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
const writes = []
const flushes = []
const storage = new Map()
const put = (key, value) => { storage.set(key, value); writes.push([key, value]) }
const bridge = { flushStorage: () => { flushes.push(storage.get(SETTINGS_KEY)) } }
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { setItem: put } })
Object.defineProperty(globalThis, 'window', { configurable: true, value: { api: bridge } })

try {
  saveSettings({ restoreSession: false })
  assert.deepEqual(flushes, ['{"restoreSession":false}'], 'request a flush in the saving turn, not after a timer')
  saveSettings({ restoreSession: true, fontSize: 19 })
  saveSettings({ restoreSession: false, fontSize: 20 })
  assert.deepEqual(flushes, writes.map(([, value]) => value), 'every changed snapshot, including a rapid follow-up, requests its own flush')
  assert.ok(writes.every(([key]) => key === SETTINGS_KEY))

  // Mobile / web have no Electron flush bridge. localStorage remains the source.
  window.api = {}
  saveSettings({ restoreSession: true })
  assert.equal(storage.get(SETTINGS_KEY), '{"restoreSession":true}')
  delete globalThis.window
  saveSettings({ fontSize: 21 })
  assert.equal(storage.get(SETTINGS_KEY), '{"fontSize":21}')

  Object.defineProperty(globalThis, 'window', { configurable: true, value: { api: bridge } })
  const count = flushes.length
  localStorage.setItem = () => { throw new Error('quota exceeded') }
  assert.doesNotThrow(() => saveSettings({ fontSize: 22 }))
  const circular = {}
  circular.self = circular
  assert.doesNotThrow(() => saveSettings(circular))
  assert.equal(flushes.length, count, 'do not flush failed writes or serialization')
  localStorage.setItem = put
  window.api = { flushStorage: () => { throw new Error('bridge unavailable') } }
  assert.doesNotThrow(() => saveSettings({ fontSize: 23 }))
  assert.equal(storage.get(SETTINGS_KEY), '{"fontSize":23}')
  console.log('PASS settings persistence: immediate per-snapshot flush, rapid updates, unavailable bridge and write errors')
} finally {
  if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow)
  else delete globalThis.window
  if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage)
  else delete globalThis.localStorage
}
