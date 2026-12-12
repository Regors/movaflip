const {contextBridge, ipcRenderer} = require('electron')
contextBridge.exposeInMainWorld('movakey',{
  ai: {
    status: ()=>ipcRenderer.invoke('ai:status'),
    connect: (id,via,key)=>ipcRenderer.invoke('ai:connect',id,via,key),
    portal: id=>ipcRenderer.invoke('ai:portal',id),
    disconnect: ()=>ipcRenderer.invoke('ai:disconnect'),
    cancel: ()=>ipcRenderer.invoke('ai:cancel'),
    ask: job=>ipcRenderer.invoke('ai:ask',job)
  },
  key: process.platform==='darwin'?'⌘ ⇧ Space':'Ctrl + Shift + Space',
  enable: on=>ipcRenderer.invoke('shortcut',on),
  receive: callback=>ipcRenderer.on('check',(_event,text)=>callback(text))
})
