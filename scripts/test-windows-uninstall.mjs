import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import afterPack, { createRemovalScript } from './windows-uninstall-manifest.mjs'

const workspace = process.cwd()
const parent = path.resolve(workspace, 'dist')
await mkdir(parent, { recursive: true })
const root = await mkdtemp(path.join(parent, 'uninstall-safety-'))
const payload = path.join(root, 'payload')
const resources = path.join(root, 'build')
const shipped = [
  'QText.exe', 'chrome_100_percent.pak', 'icudtl.dat',
  'locales/en-US.pak', 'swiftshader/vk_swiftshader.dll',
  'resources/app.asar', 'resources/qtext-markdown.ico',
  'resources/icons/32x32.png',
  'resources/app.asar.unpacked/out/main/chunks/worker-hash.cjs'
]
const personal = [
  'notes.md', 'settings.json', 'index.html', 'readme.txt', 'custom.dll',
  'locales/notes.txt', 'swiftshader/settings.json', 'resources/notes.md',
  'resources/icons/private.png', 'resources/app.asar.unpacked/personal.txt',
  'resources/app.asar.unpacked/out/main/chunks/private.md'
]
async function put(base, name, contents) {
  const file = path.join(base, name)
  await mkdir(path.dirname(file), { recursive: true })
  await writeFile(file, contents)
}
async function exists(file) {
  try { await readFile(file); return true } catch (error) {
    if (error.code === 'ENOENT') return false
    throw error
  }
}
let passed = false
try {
  for (const file of shipped) await put(payload, file, 'shipped fixture')
  const script = await createRemovalScript(payload, 'x64')
  assert.equal(script, await createRemovalScript(payload, 'x64'), 'deterministic output')
  assert.equal(/RMDir\s+\/r|\*|\?/.test(script), false, 'no recursive or wildcard removal')
  assert.ok(script.includes('Delete "$INSTDIR\\resources\\elevate.exe"'), 'include injected helper')
  for (const file of shipped) assert.ok(script.includes('Delete "$INSTDIR\\' + file.replaceAll('/', '\\') + '"'))
  assert.ok(script.indexOf('RMDir "$INSTDIR\\resources\\app.asar.unpacked\\out\\main\\chunks"') < script.indexOf('RMDir "$INSTDIR\\resources"'))
  await assert.rejects(createRemovalScript(payload, 'unknown'), /Unsupported/)
  await put(payload, '$unsafe.md', 'not NSIS syntax')
  await assert.rejects(createRemovalScript(payload, 'x64'), /Unsafe packaged name/)
  await rm(path.join(payload, '$unsafe.md'))
  await mkdir(resources)
  const context = { electronPlatformName: 'win32', arch: 1, appOutDir: payload, packager: { info: { buildResourcesDir: resources } } }
  await afterPack(context)
  assert.equal(await readFile(path.join(resources, 'qtext-uninstall-x64.nsh'), 'utf8'), script)
  await afterPack({ electronPlatformName: 'darwin' })

  if (process.platform === 'win32') {
    const cache = path.join(process.env.LOCALAPPDATA, 'electron-builder', 'Cache', 'nsis-3.0.4.1')
    const entries = await readdir(cache, { withFileTypes: true })
    let compiler = process.env.MAKENSIS || ''
    for (const entry of entries) {
      if (!entry.isDirectory() || compiler) continue
      const candidate = path.join(cache, entry.name, 'makensis.exe')
      if (await exists(candidate)) compiler = candidate
    }
    assert.ok(compiler, 'NSIS required: set MAKENSIS if it is not cached')
    const exe = path.join(root, 'cleanup-test.exe')
    const fixture = path.join(root, 'cleanup-test.nsi')
    await writeFile(fixture, [
      'Unicode true', 'RequestExecutionLevel user', 'SilentInstall silent',
      'Name "QText isolated cleanup test"', 'OutFile "' + exe + '"',
      '!define UNINSTALL_FILENAME "Uninstall QText.exe"',
      '!include "' + path.join(resources, 'qtext-uninstall-x64.nsh') + '"',
      'Section', '!insertmacro QTextRemovePayload_x64', 'RMDir "$INSTDIR"', 'SectionEnd', ''
    ].join('\n'))
    execFileSync(compiler, ['/V2', fixture], { windowsHide: true, timeout: 30000 })
    for (const keepPersonal of [false, true]) {
      const install = path.join(root, keepPersonal ? 'install with user files' : 'clean install')
      await cp(payload, install, { recursive: true })
      await put(install, 'resources/elevate.exe', 'injected')
      await put(install, 'Uninstall QText.exe', 'uninstaller fixture')
      if (keepPersonal) for (const file of personal) await put(install, file, 'user fixture ' + file)
      // NSIS requires /D= to be last and unquoted, including paths with spaces.
      execFileSync(exe, ['/S', '/D=' + install], { windowsHide: true, windowsVerbatimArguments: true, timeout: 30000 })
      for (const file of [...shipped, 'resources/elevate.exe', 'Uninstall QText.exe']) {
        assert.equal(await exists(path.join(install, file)), false, 'must remove ' + file)
      }
      if (keepPersonal) {
        for (const file of personal) assert.equal(await readFile(path.join(install, file), 'utf8'), 'user fixture ' + file)
      } else {
        await assert.rejects(readdir(install), { code: 'ENOENT' }, 'remove empty installation directory')
      }
    }
    console.log('PASS actual NSIS cleanup: shipped payload removed; user files preserved at every directory depth')
  } else console.log('SKIP native NSIS execution (Windows only)')
  passed = true
  console.log('PASS Windows payload manifest: hook, deterministic output, safety validation and exact file coverage')
} finally {
  if (passed && path.dirname(root) === parent) await rm(root, { recursive: true, force: true })
  else console.error('Retained diagnostic fixture: ' + root)
}
