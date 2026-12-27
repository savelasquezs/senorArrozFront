import type { WhatsAppRecovery } from '@/types/whatsapp'

export const recoveryWindow = 300_000

export function mediaKind(file: File, sticker = false): WhatsAppRecovery['kind'] {
  if (sticker) return 'sticker'
  const type = file.type.split('/')[0]
  return type === 'image' || type === 'audio' || type === 'video' ? type : 'document'
}

type StoredFile = { key: string; file: Blob; expires: number }
let opening: Promise<IDBDatabase> | undefined

async function storage<T>(run: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await (opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('senor-arroz-whatsapp-pending', 1)
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore('media', { keyPath: 'key' })
      store.createIndex('expires', 'expires')
    }
    request.onsuccess = () => {
      request.result.onversionchange = () => { request.result.close(); opening = undefined }
      resolve(request.result)
    }
    request.onerror = () => reject(request.error)
  }).catch(error => { opening = undefined; throw error }))
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction('media', 'readwrite')
    const request = run(tx.objectStore('media'))
    tx.oncomplete = () => resolve(request.result)
    tx.onabort = () => reject(tx.error)
  })
}

export async function fileDigest(file: File) {
  const hash = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
  return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('')
}

export const storeMedia = (row: StoredFile) => storage(store => store.put(row))
export const loadMedia = (key: string) => storage<StoredFile | undefined>(store => store.get(key))
export const forgetMedia = (key: string) => storage(store => store.delete(key)).catch(() => {})

export function purgeMedia(logout = false) {
  if (typeof indexedDB === 'undefined') return
  void storage(store => {
    if (logout) { store.clear(); return store.count() }
    const request = store.index('expires').openKeyCursor(IDBKeyRange.upperBound(Date.now()))
    request.onsuccess = () => {
      const cursor = request.result
      if (cursor) { store.delete(cursor.primaryKey); cursor.continue() }
    }
    return store.count()
  }).catch(() => {})
}
