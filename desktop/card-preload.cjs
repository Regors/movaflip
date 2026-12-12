const {contextBridge, ipcRenderer} = require('electron')
contextBridge.exposeInMainWorld('card', {
  onShow: callback => ipcRenderer.on('card:show', (_event, job) => callback(job)),
  onKey: callback => ipcRenderer.on('card:key', (_event, key) => callback(key)),
  ready: size => ipcRenderer.send('card:ready', size),
  choose: text => ipcRenderer.send('card:choose', text),
  onTyping: callback => ipcRenderer.on('card:typing', (_event, id, key, layout) =>
    ipcRenderer.send('card:typed', id, callback(key, layout)))
})
