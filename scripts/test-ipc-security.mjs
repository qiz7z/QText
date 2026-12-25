import assert from 'node:assert/strict'
import { createTrustedIpcMain } from '../src/main/ipc-security.js'

const handlers = new Map()
const events = new Map()
const ipcMain = {
  handle(channel, listener) { handlers.set(channel, listener) },
  on(channel, listener) { events.set(channel, listener) }
}
const mainFrame = {}
const sender = { id: 1, mainFrame }
const trusted = (event) => event?.sender?.id === 1
const safe = createTrustedIpcMain(ipcMain, trusted)
safe.handle('read', (_event, value) => value + 1)
safe.on('notify', (_event, value) => { sender.last = value })

assert.equal(await handlers.get('read')({ sender, senderFrame: mainFrame }, 4), 5)
assert.throws(() => handlers.get('read')({ sender: { id: 2 }, senderFrame: {} }, 4), /Untrusted renderer/)
assert.throws(() => handlers.get('read')({ sender, senderFrame: {} }, 4), /Untrusted renderer/)
assert.throws(() => handlers.get('read')({ sender }, 4), /Untrusted renderer/)
events.get('notify')({ sender, senderFrame: {} }, 'blocked')
events.get('notify')({ sender }, 'blocked')
assert.equal(sender.last, undefined)
events.get('notify')({ sender, senderFrame: mainFrame }, 'allowed')
assert.equal(sender.last, 'allowed')
console.log('PASS IPC security: rejects unregistered renderers, subframes and missing frames')
