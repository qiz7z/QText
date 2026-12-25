import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import { join, resolve } from 'node:path'
import { createPathAccess } from '../src/main/path-access.js'

const base = await fs.mkdtemp(join(os.tmpdir(), 'qtext-path-access-'))
const selected = join(base, 'selected')
const outside = join(base, 'outside')
const storagePath = join(base, 'profile', 'path-grants.json')
await fs.mkdir(selected)
await fs.mkdir(outside)
await fs.writeFile(join(selected, 'note.md'), '# selected')
await fs.writeFile(join(outside, 'secret.txt'), 'secret')

try {
  const access = createPathAccess({ storagePath })
  assert.equal(await access.allows(join(selected, 'note.md')), false)
  assert.equal(await access.grant(join(selected, 'note.md')), true)
  assert.equal(await access.allows(join(selected, 'note.md')), true)
  assert.equal(await access.allows(join(selected, 'new.md')), true, 'allows new sibling files under a granted folder')
  assert.equal(await access.allows(join(selected, '..', 'outside', 'secret.txt')), false)

  const restored = createPathAccess({ storagePath })
  assert.equal(await restored.allows(join(selected, 'note.md')), true, 'restores selected-folder grants')
  assert.equal(await restored.allows(resolve(outside, 'secret.txt')), false)

  let prompts = 0
  const prompted = createPathAccess({
    requestAccess: async (root) => { prompts += 1; return root === outside }
  })
  await Promise.all([
    prompted.assertAllowed(join(outside, 'secret.txt')),
    prompted.assertAllowed(join(outside, 'secret.txt'))
  ])
  assert.equal(prompts, 1, 'concurrent access checks share one native permission prompt')
  await assert.rejects(prompted.assertAllowed(join(base, 'denied', 'file.md')), /outside the folders selected/)
  console.log('PASS path access: explicit grants, containment, new files and persisted restoration')
} finally {
  await fs.rm(base, { recursive: true, force: true })
}
