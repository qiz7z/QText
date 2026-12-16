import assert from 'node:assert/strict'
import { mkdtemp, readFile, readdir, rmdir, unlink, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { registerFileSystemIpc } from '../src/main/filesystem.js'

const handlers = new Map()
registerFileSystemIpc({ handle: (name, handler) => handlers.set(name, handler) }, {
  network: { refresh: async () => false }
})
const root = await mkdtemp(join(tmpdir(), 'qtext-save-guard-'))
const file = join(root, 'draft.md')
const read = () => handlers.get('fs:readFile')(null, file)
const save = (text, options) => handlers.get('fs:writeFile')(null, file, text, options)
try {
  const time = 1700000000
  await writeFile(file, 'first')
  await utimes(file, time, time)
  const { content: expectedContent, mtimeMs: expectedMtimeMs } = await read()
  const options = { expectedContent, expectedMtimeMs }
  for (const shift of [-60, 0, 60]) {
    await writeFile(file, 'other')
    await utimes(file, time + shift, time + shift)
    assert.equal((await save('local', options)).conflict, 'modified')
    assert.equal(await readFile(file, 'utf8'), 'other')
  }
  await unlink(file)
  assert.equal((await save('local', options)).conflict, 'missing')
  assert.deepEqual(await readdir(root), [])
  await writeFile(file, expectedContent)
  const [first, second] = await Promise.all([save('new', options), save('concurrent', options)])
  assert.ok(first.mtimeMs)
  assert.equal(second.conflict, 'modified')
  assert.equal(await readFile(file, 'utf8'), 'new')
  assert.deepEqual(await readdir(root), ['draft.md'])
  console.log('PASS guarded save: older, same and newer mtimes, same size, removal and overlapping writes')
} finally {
  await unlink(file).catch(() => {})
  await rmdir(root)
}
