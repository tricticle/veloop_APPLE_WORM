import type { GameLevel } from './types'

const DB_NAME = 'apple-worm-offline'
const DB_VERSION = 1
const LEVELS_STORE = 'levels'
const PROGRESS_STORE = 'offline_runs'

export type OfflineRunEntry = {
  id: string
  levelId: number
  stars: number
  score: number
  moves: number
  completedAt: string
}

function openOfflineDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null)
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains(LEVELS_STORE)) {
          db.createObjectStore(LEVELS_STORE, { keyPath: 'id' })
        }
        if (!db.objectStoreNames.contains(PROGRESS_STORE)) {
          db.createObjectStore(PROGRESS_STORE, { keyPath: 'id' })
        }
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

export async function cacheLevelsOffline(levels: GameLevel[]): Promise<void> {
  const db = await openOfflineDb()
  if (!db) return
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(LEVELS_STORE, 'readwrite')
      const store = tx.objectStore(LEVELS_STORE)
      for (const level of levels) {
        store.put({
          id: level.id,
          name: level.name,
          world: level.world,
          difficulty: level.difficulty,
          grid: level.grid,
          objective: level.objective,
          cachedAt: Date.now(),
        })
      }
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
    } catch {
      resolve()
    }
  })
}

export async function saveOfflineRun(entry: OfflineRunEntry): Promise<void> {
  const db = await openOfflineDb()
  if (!db) return
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(PROGRESS_STORE, 'readwrite')
      tx.objectStore(PROGRESS_STORE).put(entry)
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
    } catch {
      resolve()
    }
  })
}

export async function getOfflineCachedCount(): Promise<number> {
  const db = await openOfflineDb()
  if (!db) return 0
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(LEVELS_STORE, 'readonly')
      const req = tx.objectStore(LEVELS_STORE).count()
      req.onsuccess = () => resolve(req.result ?? 0)
      req.onerror = () => resolve(0)
    } catch {
      resolve(0)
    }
  })
}
