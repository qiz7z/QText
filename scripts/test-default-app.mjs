// Default Markdown editor (#170): pure helpers in src/main/default-app-core.js.
import assert from 'node:assert/strict'
import {
  desktopExecProgram,
  parseDesktopEntry,
  pickLinuxDesktopFile,
  windowsAppName,
  windowsCommandExe,
  windowsDefaultState
} from '../src/main/default-app-core.js'

const EXE = 'C:\\Users\\杨\\AppData\\Local\\Programs\\QText\\QText.exe'

// Windows open commands
assert.equal(windowsCommandExe(`"${EXE}" "%1"`), EXE)
assert.equal(windowsCommandExe('C:\\Windows\\system32\\NOTEPAD.EXE %1'), 'C:\\Windows\\system32\\NOTEPAD.EXE')
assert.equal(windowsCommandExe('"C:\\Program Files\\Typora\\Typora.exe" "%1"'), 'C:\\Program Files\\Typora\\Typora.exe')
assert.equal(windowsCommandExe(''), '')
assert.equal(windowsCommandExe(null), '')

assert.equal(windowsAppName({ progId: 'Typora.md', command: '"C:\\Program Files\\Typora\\Typora.exe" "%1"' }), 'Typora')
assert.equal(windowsAppName({ progId: 'Applications\\Code.exe', command: null }), 'Code')
assert.equal(windowsAppName({ progId: 'AppX4ztfk9wxr86nxmzzq47px0nh0e58b8fw', command: null }), 'AppX4ztfk9wxr86nxmzzq47px0nh0e58b8fw')
assert.equal(windowsAppName({}), '')

// Default = .md's command runs this exe (case / slash insensitive).
assert.deepEqual(windowsDefaultState(JSON.stringify({ '.md': { progId: 'Markdown Document', command: `"${EXE.toLowerCase()}" "%1"`, source: 'user' } }), EXE), { isDefault: true, current: '' })
assert.deepEqual(windowsDefaultState({ '.md': { progId: 'Applications\\notepad.exe', command: 'C:\\Windows\\system32\\NOTEPAD.EXE %1' } }, EXE), { isDefault: false, current: 'NOTEPAD' })
// Another app that also uses the generic ProgId "Markdown Document".
assert.deepEqual(windowsDefaultState({ '.md': { progId: 'Markdown Document', command: '"D:\\Other\\Other.exe" "%1"' } }, EXE), { isDefault: false, current: 'Other' })
assert.deepEqual(windowsDefaultState('not json', EXE), { isDefault: false, current: '' })
assert.deepEqual(windowsDefaultState({}, EXE), { isDefault: false, current: '' })

// Linux desktop files
const ours = '[Desktop Entry]\nName=QText\nExec=/opt/QText/qtext %U\nType=Application\nMimeType=text/markdown;text/x-markdown;\n\n[Desktop Action new]\nExec=/opt/QText/qtext --new\n'
assert.deepEqual(parseDesktopEntry(ours), { Name: 'QText', Exec: '/opt/QText/qtext %U', Type: 'Application', MimeType: 'text/markdown;text/x-markdown;' })
assert.equal(desktopExecProgram('/opt/QText/qtext %U'), '/opt/QText/qtext')
assert.equal(desktopExecProgram('"/opt/QText Notes/qtext" %f'), '/opt/QText Notes/qtext')
assert.equal(desktopExecProgram('env ELECTRON_OZONE=1 FOO=x qtext %U'), 'qtext')
assert.equal(desktopExecProgram(''), '')
const candidates = [
  { id: 'other.desktop', text: '[Desktop Entry]\nExec=/usr/bin/typora %U', programPath: '/usr/share/typora/Typora' },
  { id: 'qtext-old.desktop', text: '[Desktop Entry]\nExec=/opt/QText/qtext', programPath: '/opt/QText/qtext' },
  { id: 'qtext.desktop', text: ours, programPath: '/opt/QText/qtext' }
]
assert.equal(pickLinuxDesktopFile(candidates, '/opt/QText/qtext'), 'qtext.desktop')
assert.equal(pickLinuxDesktopFile(candidates.slice(0, 2), '/opt/QText/qtext'), 'qtext-old.desktop')
assert.equal(pickLinuxDesktopFile(candidates, '/elsewhere/qtext'), null)

console.log('PASS default-app core')
