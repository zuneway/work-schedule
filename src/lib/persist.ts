/** 同步鍵值儲存：網頁用 localStorage；桌面版寫入 Electron userData（關程式再開仍保留） */

type NativeStore = {
  storageGet: (key: string) => string | null
  storageSet: (key: string, value: string) => void
  storageRemove: (key: string) => void
}

type SyncStore = {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
  removeItem: (key: string) => void
}

function getNative(): NativeStore | null {
  if (typeof window === 'undefined') return null
  const native = window.workScheduleNative
  if (
    native &&
    typeof native.storageGet === 'function' &&
    typeof native.storageSet === 'function' &&
    typeof native.storageRemove === 'function'
  ) {
    return native
  }
  return null
}

function createStore(): SyncStore {
  const native = getNative()
  if (!native) {
    return {
      getItem: (key) => {
        try {
          return localStorage.getItem(key)
        } catch {
          return null
        }
      },
      setItem: (key, value) => {
        try {
          localStorage.setItem(key, value)
        } catch {
          /* quota / private mode */
        }
      },
      removeItem: (key) => {
        try {
          localStorage.removeItem(key)
        } catch {
          /* ignore */
        }
      },
    }
  }

  return {
    getItem(key) {
      try {
        let value = native.storageGet(key)
        if (value == null) {
          // 舊版桌面曾只寫 localStorage（且埠號亂跳導致常遺失）；能讀到就搬進檔案
          value = localStorage.getItem(key)
          if (value != null) native.storageSet(key, value)
        }
        return value
      } catch {
        return null
      }
    },
    setItem(key, value) {
      try {
        native.storageSet(key, value)
      } catch {
        /* ignore */
      }
      try {
        localStorage.setItem(key, value)
      } catch {
        /* ignore */
      }
    },
    removeItem(key) {
      try {
        native.storageRemove(key)
      } catch {
        /* ignore */
      }
      try {
        localStorage.removeItem(key)
      } catch {
        /* ignore */
      }
    },
  }
}

export const persist = createStore()
