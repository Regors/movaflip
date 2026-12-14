const {contextBridge, ipcRenderer} = require('electron')
contextBridge.exposeInMainWorld('movaflip',{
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
  receive: callback=>ipcRenderer.on('check',(_event,text)=>callback(text)),
  system: ()=>ipcRenderer.invoke('system'),
  login: on=>ipcRenderer.invoke('login',on),
  typing: (on,ask)=>ipcRenderer.invoke('typing',on,ask),
  double: (on,ask)=>ipcRenderer.invoke('double',on,ask),
  doubleAI: mode=>ipcRenderer.invoke('doubleAI',mode),
  onDoubleAI: callback=>ipcRenderer.on('doubleAI',(_event,mode)=>callback(mode)),
  onDouble: callback=>ipcRenderer.on('double',(_event,on)=>callback(on)),
  onTyping: callback=>ipcRenderer.on('typing',(_event,on)=>callback(on)),
  access: ()=>ipcRenderer.invoke('access'),
  locale: code=>ipcRenderer.invoke('locale',code),
  license: (action,value)=>ipcRenderer.invoke('license',action,value),
  exclude: list=>ipcRenderer.invoke('exclude',list),
  update: (action,value)=>ipcRenderer.invoke('update',action,value),
  onUpdate: callback=>ipcRenderer.on('update',(_event,state)=>callback(state))
})
