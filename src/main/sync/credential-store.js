import fs from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { randomUUID } from 'node:crypto'

const STORE_VERSION = 1

const storePathFor = (userDataPath) => join(userDataPath, 'sync', 'credentials.json')

export class CredentialStore {
  constructor({ userDataPath, safeStorage, platform = process.platform }) {
    this.userDataPath = userDataPath
    this.safeStorage = safeStorage
    this.platform = platform
    this.queue = Promise.resolve()
  }

  async assertAvailable() {
    const safeStorage = this.safeStorage
    if (process.versions.electron && typeof safeStorage?.isAsyncEncryptionAvailable !== 'function') {
      throw new Error('当前 QText 版本不支持异步系统凭据存储，请升级应用后重试。')
    }
    const available = typeof safeStorage?.isAsyncEncryptionAvailable === 'function'
      ? await safeStorage.isAsyncEncryptionAvailable()
      : safeStorage?.isEncryptionAvailable?.() === true
    if (!available) {
      throw new Error('当前系统无法安全保存同步密码，请先启用系统钥匙串或凭据服务。')
    }
    if (this.platform === 'linux') {
      const backend = safeStorage.getSelectedStorageBackend?.()
      if (backend === 'basic_text' || !backend || backend === 'unknown') {
        throw new Error('Linux 当前未连接安全钥匙串。请安装并启用 GNOME Keyring 或 KWallet 后重启 QText，再保存同步密码。')
      }
    }
  }

  async exclusive(operation) {
    const previous = this.queue
    let release
    this.queue = new Promise((resolve) => { release = resolve })
    await previous
    try {
      return await operation()
    } finally {
      release()
    }
  }

  async encrypt(value) {
    const encode = this.safeStorage.encryptStringAsync || (!process.versions.electron && this.safeStorage.encryptString)
    if (typeof encode !== 'function') throw new Error('系统安全存储不支持异步加密。')
    return Buffer.from(await encode.call(this.safeStorage, value)).toString('base64')
  }

  async decrypt(encrypted) {
    const decode = this.safeStorage.decryptStringAsync || (!process.versions.electron && this.safeStorage.decryptString)
    if (typeof decode !== 'function') throw new Error('系统安全存储不支持异步解密。')
    const payload = Buffer.from(encrypted, 'base64')
    let result = await decode.call(this.safeStorage, payload)
    if (typeof result === 'string') return { result, shouldReEncrypt: false }
    for (let attempt = 0; result?.shouldReEncrypt === true && attempt < 3; attempt += 1) {
      result = await decode.call(this.safeStorage, payload)
    }
    if (result?.shouldReEncrypt === true) throw new Error('安全存储密钥轮换未完成。')
    return result
  }

  async readAll() {
    try {
      const raw = JSON.parse(await fs.readFile(storePathFor(this.userDataPath), 'utf8'))
      return raw?.version === STORE_VERSION && raw.items && typeof raw.items === 'object' ? raw.items : {}
    } catch (error) {
      if (error?.code === 'ENOENT') return {}
      throw new Error(`无法读取同步凭据：${error?.message || error}`)
    }
  }

  async writeAll(items) {
    const path = storePathFor(this.userDataPath)
    await fs.mkdir(dirname(path), { recursive: true, mode: 0o700 })
    const temp = `${path}.${process.pid}.${randomUUID()}.tmp`
    await fs.writeFile(temp, JSON.stringify({ version: STORE_VERSION, items }, null, 2) + '\n', {
      encoding: 'utf8', mode: 0o600
    })
    await fs.rename(temp, path)
  }

  async set(id, value) {
    await this.assertAvailable()
    return this.exclusive(async () => {
      const items = await this.readAll()
      items[id] = await this.encrypt(JSON.stringify(value))
      await this.writeAll(items)
    })
  }

  async get(id) {
    await this.assertAvailable()
    return this.exclusive(async () => {
      const items = await this.readAll()
      const encrypted = items[id]
      if (!encrypted) return null
      try {
        const decrypted = await this.decrypt(encrypted)
        if (typeof decrypted?.result !== 'string') throw new Error('Invalid decrypted credential.')
        return JSON.parse(decrypted.result)
      } catch (error) {
        if (/temporarily unavailable|暂时不可用/i.test(String(error?.message || error))) {
          throw new Error('系统凭据服务暂时不可用，请稍后重试。')
        }
        throw new Error('同步凭据无法解密，请重新连接云端。')
      }
    })
  }

  async remove(id) {
    return this.exclusive(async () => {
      const items = await this.readAll()
      delete items[id]
      await this.writeAll(items)
    })
  }
}
