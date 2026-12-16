// Pause the actual useFileOps write at the IPC boundary, then type before it resolves.
import assert from 'node:assert/strict'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { isTabDirty } from '../src/renderer/src/lib/tab-state.js'

globalThis.window = new EventTarget()
window.api = {}
const { useFileOps } = await import('../src/renderer/src/hooks/useFileOps.js')

async function run(kind, typing, time = 11) {
  const image = kind === 'image'
  const base = 'first\n\nlast\n'
  const text = image ? '![](data:image/png;base64,YQ==)\n' : 'edited\n\nlast\n'
  const tab = { id: 'a', path: 'note.md', title: 'note.md', content: text, savedContent: base, mtimeMs: 10, reloadNonce: 0 }
  let disk = { content: kind === 'merge' ? 'first\n\nexternal\n' : base, mtimeMs: time }
  const tabsRef = { current: [tab] }
  const liveContentRef = { current: new Map() }
  let state = [tab]
  const setTabs = (update) => { state = update(state) }
  let ops
  const commitAllLive = () => {
    if (!liveContentRef.current.has('a')) return
    state = tabsRef.current = [{ ...state[0], content: liveContentRef.current.get('a') }]
    liveContentRef.current.clear()
  }
  let release, start
  const waiting = new Promise((resolve) => { start = resolve })
  const pause = new Promise((resolve) => { release = resolve })
  window.api = {
    readFile: async () => disk,
    inlineForSave: async (content) => ({ content: content.replace('data:image/png;base64,YQ==', './assets/p.png'), changed: image }),
    writeFile: async (_, content) => {
      start()
      await pause
      disk = { content, mtimeMs: disk.mtimeMs + 1 }
      return { mtimeMs: disk.mtimeMs }
    }
  }
  function Harness() {
    ops = useFileOps({ tabsRef, tabs: state, liveContentRef, commitAllLive, setTabs,
      getMarkdownForTab: () => tabsRef.current[0].content, initialFolderRoots: [], tRef: { current: (key) => key } })
    return null
  }
  renderToString(React.createElement(Harness))
  const save = ops.saveTab('a')
  await waiting
  const next = text.replace(/^([^\n]*)/, '$1 more')
  if (typing === 'source') liveContentRef.current.set('a', next)
  if (typing === 'rich') ops.updateContent('a', next, false)
  if (typing === 'pending') ops.markRichEditPending('a')
  release()
  assert.equal((await save).ok, true)
  commitAllLive()
  assert.deepEqual(state, tabsRef.current)
  assert.equal(isTabDirty(state[0]), !!typing)
  if (typing) {
    assert.equal(state[0].reloadNonce, 0)
    if (typing === 'pending') ops.updateContent('a', next, false)
    assert.equal(state[0].content, next)
    assert.equal((await ops.saveTab('a')).ok, true)
    assert.ok(disk.content.includes(' more'))
  }
  if (image) assert.ok(disk.content.includes('./assets/p.png'))
  if (kind === 'merge') assert.ok(disk.content.includes('external'))
  assert.equal(state[0].content, disk.content)
  assert.equal(isTabDirty(state[0]), false)
}
for (const kind of ['plain', 'image', 'merge']) {
  for (const input of [null, 'rich', 'pending', 'source']) await run(kind, input)
}
for (const time of [9, 10]) await run('merge', 'source', time)
console.log('PASS save races: normal write, image relocation and external merge, live source, rich, pending and follow-up saves')
