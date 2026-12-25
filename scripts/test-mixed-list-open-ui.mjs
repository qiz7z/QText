import { launchBuiltElectron, stopBuiltElectron } from './lib/electron-test-app.mjs'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { sleep } from './lib/cdp.mjs'
import assert from 'node:assert/strict'
const root = await mkdtemp(join(tmpdir(), 'qtext-list-open-'))
const file = join(root, 'sample.md')
const source = process.argv[2] ? await readFile(process.argv[2], 'utf8') : '## 示例\n\n1. **甲**\n2. **乙**\n$$x = y$$\n3. **丙**\n4. **丁**\n- - 子项甲\n- - 子项乙\n\n末尾\n'
await writeFile(file, source)
const app = await launchBuiltElectron({ profileDir: join(root, 'profile'), port: 23400 + process.pid % 500, appArgs: [file, '--qtext-input-trace'] })
try {
  for (let i = 0; i < 100 && !await app.evaluate('!!window.__hmSourceReprintHarness'); i++) await sleep(100)
  await sleep(1200)
  const result = await app.evaluate(`(() => {
    const h = window.__hmSourceReprintHarness
    const pm = h.view().dom
    return [...pm.children].slice(-4).map(n => [n.tagName, n.offsetHeight, n.innerText.length, n.querySelectorAll('li').length])
  })()`)
  console.log(result)
  assert.deepEqual(result.map(r => r[0]), ['H2', 'OL', 'UL', 'P'])
  assert.ok(result.every(r => r[1] && r[2]))
  assert.equal(result[1][3], 4)
  assert.equal(result[2][3], 4)
  assert.equal(await readFile(file, 'utf8'), source)
} finally {
  await stopBuiltElectron(app, { removeProfile: true })
}
