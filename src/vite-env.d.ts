/// <reference types="vite/client" />

interface WorkScheduleNative {
  storageGet: (key: string) => string | null
  storageSet: (key: string, value: string) => void
  storageRemove: (key: string) => void
}

interface Window {
  workScheduleNative?: WorkScheduleNative
}
