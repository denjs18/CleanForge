const { contextBridge, ipcRenderer } = require('electron')

async function call(channel, payload) {
  const { data, error } = await ipcRenderer.invoke(channel, payload)
  if (error) throw new Error(error)
  return data
}

contextBridge.exposeInMainWorld('cleanforge', {
  scan: (job, name, params) => call('scan', { job, name, params }),
  overview: (job) => call('overview', { job }),
  act: (job, name, params) => call('act', { job, name, params }),
  cancel: (job) => call('cancel', { job }),
  state: () => call('state'),
  pickFolder: () => call('pick-folder'),
  savePdf: () => call('pdf'),
  onProgress: (listener) => {
    const handler = (_event, data) => listener(data)
    ipcRenderer.on('progress', handler)
    return () => ipcRenderer.removeListener('progress', handler)
  },
})
