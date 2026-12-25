import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { CredentialStore } from '../src/main/sync/credential-store.js'
import { ConnectionRegistry } from '../src/main/sync/connections.js'

const root = await fs.mkdtemp(join(tmpdir(), 'qtext-sync-credentials-'))
let rotateOnNextRead = false
let encryptCount = 0
let decryptCount = 0
const fakeSafeStorage = {
  isAsyncEncryptionAvailable: async () => true,
  getSelectedStorageBackend: () => 'gnome_libsecret',
  encryptStringAsync: async (value) => { encryptCount += 1; return Buffer.from(`secret:${value}`) },
  decryptStringAsync: async (value) => {
    decryptCount += 1
    if (rotateOnNextRead) {
      rotateOnNextRead = false
      return { result: value.toString().replace(/^secret:/, ''), shouldReEncrypt: true }
    }
    return { result: value.toString().replace(/^secret:/, ''), shouldReEncrypt: false }
  }
}
try {
  const credentials = new CredentialStore({ userDataPath: root, safeStorage: fakeSafeStorage })
  await credentials.set('one', { password: 'do-not-leak' })
  assert.deepEqual(await credentials.get('one'), { password: 'do-not-leak' })
  rotateOnNextRead = true
  const encryptedBeforeRotation = await fs.readFile(join(root, 'sync', 'credentials.json'), 'utf8')
  const decryptCountBeforeRotation = decryptCount
  assert.deepEqual(await credentials.get('one'), { password: 'do-not-leak' })
  assert.equal(decryptCount, decryptCountBeforeRotation + 2, 'key rotation retries asynchronous decryption')
  assert.equal(encryptCount, 1, 'decrypt rotation does not invent or persist a new ciphertext')
  assert.equal(await fs.readFile(join(root, 'sync', 'credentials.json'), 'utf8'), encryptedBeforeRotation)
  assert.deepEqual(await credentials.get('one'), { password: 'do-not-leak' })
  assert.equal(encryptCount, 1, 'reading credentials never rewrites ciphertext')
  await credentials.writeAll({ legacy: Buffer.from('secret:{\"password\":\"legacy\"}').toString('base64') })
  assert.deepEqual(await credentials.get('legacy'), { password: 'legacy' }, 'async decrypt reads credentials created by the synchronous API')

  const weakLinuxStore = new CredentialStore({
    userDataPath: root,
    platform: 'linux',
    safeStorage: { ...fakeSafeStorage, getSelectedStorageBackend: () => 'basic_text' }
  })
  await assert.rejects(weakLinuxStore.set('weak', { password: 'must-not-store' }), /GNOME Keyring 或 KWallet/)
  const afterWeakAttempt = await fs.readFile(join(root, 'sync', 'credentials.json'), 'utf8')
  assert.equal(afterWeakAttempt.includes('must-not-store'), false)
  const raw = await fs.readFile(join(root, 'sync', 'credentials.json'), 'utf8')
  assert.equal(raw.includes('do-not-leak'), false)

  const testedPasswords = []
  const testedSecrets = []
  const registry = new ConnectionRegistry({
    userDataPath: root,
    credentialStore: credentials,
    createWebDavProvider: (config) => ({ testConnection: async () => { testedPasswords.push(config.password) } }),
    createS3Provider: (config) => ({ testConnection: async () => { testedSecrets.push(config.secretAccessKey) } })
  })
  const connection = await registry.addWebDav({
    name: 'Nextcloud', endpoint: 'https://cloud.example.test/dav', username: 'alice', password: 'do-not-leak', userAgent: 'QText-test/1.0'
  })
  assert.equal(connection.password, undefined)
  assert.equal(connection.userAgent, 'QText-test/1.0')
  assert.equal((await registry.list()).length, 1)
  const updatedWebDav = await registry.update(connection.id, {
    name: 'Renamed Nextcloud', endpoint: 'https://cloud.example.test/dav-new', username: 'bob', password: '', userAgent: 'QText-test/1.1'
  })
  assert.equal(updatedWebDav.name, 'Renamed Nextcloud')
  assert.equal(updatedWebDav.password, undefined)
  assert.equal(updatedWebDav.userAgent, 'QText-test/1.1')
  assert.deepEqual(testedPasswords, ['do-not-leak', 'do-not-leak'])

  const s3 = await registry.addS3({
    name: 'MinIO', endpoint: 'https://s3.example.test', bucket: 'qtext', region: 'us-east-1',
    accessKeyId: 'access-one', secretAccessKey: 'secret-one', userAgent: 'QText-test/1.0'
  })
  const updatedS3 = await registry.update(s3.id, {
    name: 'Renamed MinIO', endpoint: 'https://s3.example.test', bucket: 'qtext', region: 'us-east-1',
    accessKeyId: 'access-two', secretAccessKey: '', userAgent: 'QText-test/1.1'
  })
  assert.equal(updatedS3.accessKeyId, 'access-two')
  assert.equal(updatedS3.userAgent, 'QText-test/1.1')
  assert.equal(updatedS3.secretAccessKey, undefined)
  assert.deepEqual(testedSecrets, ['secret-one', 'secret-one'])
  await registry.update(s3.id, {
    name: 'Renamed MinIO', endpoint: 'https://s3.example.test', bucket: 'qtext', region: 'us-east-1',
    accessKeyId: 'access-two', secretAccessKey: 'secret-two', userAgent: 'QText-test/1.1'
  })
  assert.deepEqual(testedSecrets, ['secret-one', 'secret-one', 'secret-two'])
  assert.deepEqual(await credentials.get(`s3:${s3.id}`), { secretAccessKey: 'secret-two' })
  const connectionFile = await fs.readFile(join(root, 'sync', 'connections.json'), 'utf8')
  assert.equal(connectionFile.includes('secret-two'), false)
  await registry.remove(connection.id)
  assert.equal(await credentials.get(`webdav:${connection.id}`), null)
  await registry.remove(s3.id)
} finally {
  await fs.rm(root, { recursive: true, force: true })
}

console.log('PASS sync credentials: encrypted secret store and password-free connection registry')
