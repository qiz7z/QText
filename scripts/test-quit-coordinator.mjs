import assert from 'node:assert/strict'
import { createQuitCoordinator } from '../src/main/quit-coordinator.js'

function fixture() {
  let targets = [1, 2].map((wcId) => ({ wcId, ready: true, documents: [{ id: String(wcId), title: `doc-${wcId}` }] }))
  const events = []
  let ignore = false
  let failSave = false
  let cancelled = 0
  const q = createQuitCoordinator({
    timeoutMs: 35,
    saveTimeoutMs: 100,
    participants: () => targets,
    onCancel: () => cancelled++,
    send: (entry, channel, payload) => {
      events.push({ id: entry.wcId, ...payload })
      if (payload.action === 'release' || ignore) return
      if (payload.action === 'save' && !failSave) entry.documents = []
      queueMicrotask(() => q.reply(entry, { ...payload, ok: !(failSave && payload.action === 'save'), documents: entry.documents }))
    }
  })
  return { q, events, targets, setTargets: (v) => { targets = v }, ignore: () => { ignore = true }, fail: () => { failSave = true }, cancelled: () => cancelled }
}
{
  const f = fixture(), s = await f.q.prepare()
  assert.equal(s.dirty, 2)
  assert.equal(s.documents.length, 2)
  assert.equal(await f.q.verify(s.token, true), false, 'cannot claim dirty windows were saved')
  assert.equal(f.cancelled(), 1)
}
{
  const f = fixture(), s = await f.q.prepare()
  assert.equal((await f.q.save('stale')).ok, false)
  assert.equal((await f.q.save(s.token)).ok, true)
  assert.deepEqual(f.events.filter((e) => e.action === 'save').map((e) => e.id), [1, 2])
  assert.equal(await f.q.verify(s.token, true), true)
  f.q.cancel()
}
{
  const f = fixture(), s = await f.q.prepare()
  assert.equal(await f.q.verify(s.token, false), true, 'explicit discard covers exactly original dirty tabs')
  f.targets[1].documents.push({ id: 'new', title: 'new draft' })
  assert.equal(await f.q.verify(s.token, false), false, 'new dirty tab is never silently discarded')
}
{
  const f = fixture(), s = await f.q.prepare()
  f.fail()
  assert.equal((await f.q.save(s.token)).ok, false)
  assert.equal(f.q.active(), false)
  assert.equal(f.events.filter((e) => e.action === 'release').length, 2)
}
{
  const f = fixture(), s = await f.q.prepare()
  f.setTargets([...f.targets, { wcId: 3, ready: true }])
  assert.equal(await f.q.verify(s.token, false), false, 'window set must not change')
  f.q.cancel()
}
{
  const f = fixture()
  f.ignore()
  const preparing = f.q.prepare()
  const request = f.events[0]
  f.q.reply({ wcId: 99 }, { ...request, ok: true, documents: [] })
  f.q.reply(f.targets[0], { ...request, token: 'stale', ok: true, documents: [] })
  assert.equal((await preparing).ok, false, 'timeout and spoofed/stale replies fail closed')
  assert.equal(f.q.active(), false)
}
{
  const f = fixture(), s = await f.q.prepare()
  f.q.participantGone(2)
  assert.equal(f.q.active(), false)
  assert.equal((await f.q.save(s.token)).ok, false)
}
console.log('PASS quit coordinator: aggregate, sequential save, final verify, explicit discard, failure, new/dead windows, timeout, stale and foreign replies')
