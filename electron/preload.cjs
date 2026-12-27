const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('desktop',{
 pdf:()=>ipcRenderer.invoke('save-pdf'),
 printers:()=>ipcRenderer.invoke('printers'),
 print:options=>ipcRenderer.invoke('print',options),
 lan:{
  hostStart:options=>ipcRenderer.invoke('lan:host-start',options),
  hostStop:()=>ipcRenderer.invoke('lan:host-stop'),
  hostStatus:()=>ipcRenderer.invoke('lan:host-status'),
  hostConfig:()=>ipcRenderer.invoke('lan:host-config'),
  kickUser:userId=>ipcRenderer.invoke('lan:kick-user',userId),
  saveAutoBackup:books=>ipcRenderer.invoke('lan:save-auto-backup',books),
  backupInfo:()=>ipcRenderer.invoke('lan:backup-info'),
  openBackups:()=>ipcRenderer.invoke('lan:open-backups'),
  deviceInfo:()=>ipcRenderer.invoke('lan:device-info')
 }
})
