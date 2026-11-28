// Keeps the opened save across page reloads. IndexedDB stores the bytes as they are,
// so there is no size blow-up (and no 5 MB quota) as there was with JSON in localStorage.

const DB_NAME = 'jsee-keeper'
const STORE = 'kv'
const KEY = 'save'

function openDb() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, 1)
        request.onupgradeneeded = () => request.result.createObjectStore(STORE)
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
    })
}

async function withStore(mode, run) {
    const db = await openDb()
    try {
        return await new Promise((resolve, reject) => {
            const transaction = db.transaction(STORE, mode)
            const request = run(transaction.objectStore(STORE))
            transaction.oncomplete = () => resolve(request.result)
            transaction.onerror = transaction.onabort = () => reject(transaction.error)
        })
    } finally {
        db.close()
    }
}

// Persistence is a convenience: when storage is unavailable (private mode, quota...) the app still works.

/** @returns {Promise<{name: string, bytes: Uint8Array}|undefined>} */
export const loadSave = () => withStore('readonly', store => store.get(KEY)).catch(() => undefined)

/** @returns {Promise<void>} */
export const storeSave = (name, bytes) => withStore('readwrite', store => store.put({name, bytes}, KEY)).catch(() => {})

/** @returns {Promise<void>} */
export const clearSave = () => withStore('readwrite', store => store.delete(KEY)).catch(() => {})

/** Small UI preferences (active tab, selected character). */
export const prefs = {
    getInt(key, fallback = 0) {
        try {
            const value = parseInt(localStorage.getItem(key), 10)
            return Number.isNaN(value) ? fallback : value
        } catch {
            return fallback
        }
    },
    set(key, value) {
        try {
            localStorage.setItem(key, String(value))
        } catch {
            // Ignore: preferences are optional.
        }
    },
    remove(...keys) {
        try {
            keys.forEach(key => localStorage.removeItem(key))
        } catch {
            // Ignore.
        }
    },
}
