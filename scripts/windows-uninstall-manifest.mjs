import { readdir, writeFile } from 'node:fs/promises'
import path from 'node:path'

// Generate deletion commands from this build, including hashed worker chunks.
// Never use wildcards or recursive RMDir: preserve user-added files at any depth.
export async function createRemovalScript(appOutDir, arch) {
  if (!['x64', 'ia32', 'arm64'].includes(arch)) throw new Error('Unsupported Windows architecture: ' + arch)
  const files = []
  const dirs = []
  async function walk(dir, relative = '') {
    const entries = (await readdir(dir, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name, 'en'))
    for (const entry of entries) {
      // NSIS expands wildcards, variables and preprocessor directives. Reject
      // unusual names instead of emitting a broader deletion command.
      if (/[\u0000-\u001f"$*?]/.test(entry.name)) throw new Error('Unsafe packaged name: ' + entry.name)
      const name = relative ? relative + '/' + entry.name : entry.name
      if (entry.isSymbolicLink()) throw new Error('Unexpected packaged symlink: ' + name)
      if (entry.isDirectory()) {
        dirs.push(name)
        await walk(path.join(dir, entry.name), name)
      } else if (entry.isFile()) files.push(name)
      else throw new Error('Unexpected packaged entry: ' + name)
    }
  }
  await walk(appOutDir)
  // electron-builder injects elevate.exe into the NSIS archive after afterPack.
  if (!files.includes('resources/elevate.exe')) files.push('resources/elevate.exe')
  const quote = (name) => name.replaceAll('/', '\\')
  const lines = [
    '; Generated from the packaged payload. Do not edit or commit.',
    '!macro QTextRemovePayload_' + arch,
    '  Delete "$INSTDIR\\' + '${UNINSTALL_FILENAME}"',
    ...files.sort().map((file) => '  Delete "$INSTDIR\\' + quote(file) + '"'),
    ...dirs.sort((a, b) => b.split('/').length - a.split('/').length || b.localeCompare(a, 'en'))
      .map((dir) => '  RMDir "$INSTDIR\\' + quote(dir) + '"'),
    '!macroend',
    ''
  ]
  return lines.join('\n')
}

export default async function afterPack(context) {
  if (context.electronPlatformName !== 'win32') return
  const arch = { 0: 'ia32', 1: 'x64', 3: 'arm64' }[context.arch]
  const script = await createRemovalScript(context.appOutDir, arch)
  const destination = path.join(context.packager.info.buildResourcesDir, 'qtext-uninstall-' + arch + '.nsh')
  await writeFile(destination, script)
  console.log('Generated surgical Windows uninstall list: ' + destination)
}
