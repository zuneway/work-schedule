const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('workScheduleNative', {
  storageGet: (key) => ipcRenderer.sendSync('ws:storage-get', key),
  storageSet: (key, value) => {
    ipcRenderer.sendSync('ws:storage-set', key, value)
  },
  storageRemove: (key) => {
    ipcRenderer.sendSync('ws:storage-remove', key)
  },
})
