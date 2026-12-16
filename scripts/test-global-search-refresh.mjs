import assert from 'node:assert/strict'
import { mkdtemp, rename, rmdir, unlink, utimes, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { searchWorkspace } from '../src/main/globalsearch.js'

const root = await mkdtemp(join(tmpdir(), 'qtext-search-'))
const paths = ['a.md', 'b.md', '.hidden.md', 'renamed.md'].map((name) => join(root, name))
const [first, added, hidden, renamed] = paths
const names = async (query, showHidden = false) => {
  const result = await searchWorkspace({ roots: [root], query, showHidden }, { markdownPattern: /\.md$/i })
  return result.files.map((file) => file.name).sort()
}
try {
  await writeFile(first, 'first')
  await utimes(first, 1700000000, 1700000000)
  await writeFile(hidden, 'hello')
  assert.deepEqual(await names('first'), ['a.md'])
  await writeFile(added, 'hello')
  assert.deepEqual(await names('hello'), ['b.md'])
  assert.deepEqual(await names('hello', true), ['.hidden.md', 'b.md'])
  await rename(added, renamed)
  assert.deepEqual(await names('hello'), ['renamed.md'])
  await unlink(renamed)
  assert.deepEqual(await names('hello'), [])
  await writeFile(first, 'other')
  await utimes(first, 1700000000, 1700000000)
  assert.deepEqual(await names('first'), [])
  assert.deepEqual(await names('other'), ['a.md'])
  console.log('PASS search refresh: creation, visibility, rename, removal and same-size same-mtime edits')
} finally {
  for (const file of paths) await unlink(file).catch(() => {})
  await rmdir(root)
}
