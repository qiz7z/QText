import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import { join } from 'node:path'
import { createPathAccess } from '../src/main/path-access.js'
import { registerFileSystemIpc } from '../src/main/filesystem.js'

const base = await fs.mkdtemp(join(os.tmpdir(), 'qtext-fs-access-'))
const selected = join(base, 'selected')
const outside = join(base, 'outside')
await fs.mkdir(selected)
await fs.mkdir(outside)
const selectedFile = join(selected, 'note.md')
const outsideFile = join(outside, 'secret.md')
await fs.writeFile(selectedFile, '# selected')
await fs.writeFile(outsideFile, '# secret')

try {
  const access = createPathAccess()
  await access.grant(selected)
  const handlers = new Map()
  registerFileSystemIpc({ handle: (channel, fn) => handlers.set(channel, fn) }, {
    shell: { trashItem: async () => {} },
    markdownPattern: /\.md$/i,
    isPathAllowed: access.allows,
    grantPath: access.grant
  })

  const read = await handlers.get('fs:readFile')(null, selectedFile)
  assert.equal(read.content, '# selected')
  await assert.rejects(handlers.get('fs:readFile')(null, outsideFile), /outside the folders selected/)
  await assert.rejects(handlers.get('fs:writeFile')(null, outsideFile, 'changed'), /outside the folders selected/)
  await assert.rejects(handlers.get('fs:readDir')(null, outside), /outside the folders selected/)
  assert.equal(await fs.readFile(outsideFile, 'utf8'), '# secret')

  const created = join(selected, 'new.md')
  assert.equal(await handlers.get('fs:createFile')(null, created, '# new'), true)
  assert.equal(await fs.readFile(created, 'utf8'), '# new')
  const dropped = await handlers.get('fs:authorizeDroppedPaths')(null, [outsideFile])
  assert.equal(dropped.length, 1)
  assert.equal(await access.allows(outsideFile), true, 'a validated native-drop handoff adds a folder grant')
  console.log('PASS filesystem access: blocks unselected paths and permits selected-folder edits')
} finally {
  await fs.rm(base, { recursive: true, force: true })
}
