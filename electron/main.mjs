import {app,BrowserWindow,ipcMain,dialog,shell} from 'electron'
import {writeFile} from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {createLanServer,getBackupInfo,loadHostConfig,portalDbExists,saveAutoBackup} from './lanSync.mjs'

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..')
app.setName('Estimator')
app.commandLine.appendSwitch('lang','en-IN')
app.disableHardwareAcceleration()

let lanServer=null,quitting=false

if(!app.requestSingleInstanceLock())app.quit()
else app.whenReady().then(()=>{
 const userDataDir=app.getPath('userData')
 lanServer=createLanServer(userDataDir)
 Promise.all([loadHostConfig(userDataDir),portalDbExists(userDataDir)]).then(([cfg,exists])=>{
  if(cfg?.autoStart!==false&&exists){
   return lanServer.start({port:cfg?.port||47821,name:cfg?.portalName||'Office LAN Portal',persist:false})
  }
  return null
 }).catch(()=>{})
 const win=new BrowserWindow({width:1280,height:850,minWidth:1000,minHeight:650,autoHideMenuBar:true,webPreferences:{contextIsolation:true,nodeIntegration:false,sandbox:true,preload:path.join(root,'electron/preload.cjs')}})
 win.on('close',e=>{
  if(quitting)return
  const choice=dialog.showMessageBoxSync(win,{type:'question',buttons:['Stay','Exit'],defaultId:0,cancelId:0,title:'Confirm Exit',message:'Are you sure you want to exit Estimator?',detail:'Any unsaved work or open session will be closed.'})
  if(choice===0)e.preventDefault()
  else quitting=true
 })
 win.webContents.on('will-prevent-unload',e=>{if(quitting)e.preventDefault()})
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
 const assertSender=event=>{if(event.sender!==win.webContents)throw Error('Unknown sender')}

 ipcMain.handle('printers',event=>{assertSender(event);return win.webContents.getPrintersAsync()})
 ipcMain.handle('print',async(event,options)=>{assertSender(event);return new Promise((resolve,reject)=>win.webContents.print({silent:false,deviceName:typeof options?.name==='string'?options.name:'',pageSize:options?.pageSize==='Letter'?'Letter':'A4'},(ok,reason)=>ok?resolve(true):reject(Error(reason))))})
 ipcMain.handle('save-pdf',async(event)=>{assertSender(event);const result=await dialog.showSaveDialog(win,{defaultPath:'document.pdf',filters:[{name:'PDF',extensions:['pdf']}]});if(!result.canceled){const data=await win.webContents.printToPDF({printBackground:true,preferCSSPageSize:true});await writeFile(result.filePath,data)}return !result.canceled})

 ipcMain.handle('lan:host-start',(event,options)=>{assertSender(event);return lanServer.start(options)})
 ipcMain.handle('lan:host-stop',event=>{assertSender(event);return lanServer.stop({disableAutoStart:true})})
 ipcMain.handle('lan:host-status',event=>{assertSender(event);return lanServer.status()})
 ipcMain.handle('lan:host-config',event=>{assertSender(event);return loadHostConfig(userDataDir)})
 ipcMain.handle('lan:kick-user',(event,userId)=>{assertSender(event);return {ok:true,kicked:lanServer.kickUser(String(userId||'')),status:lanServer.status()}})
 ipcMain.handle('lan:save-auto-backup',(event,books)=>{assertSender(event);return saveAutoBackup(userDataDir,books)})
 ipcMain.handle('lan:backup-info',event=>{assertSender(event);return getBackupInfo(userDataDir)})
 ipcMain.handle('lan:open-backups',async event=>{assertSender(event);const info=await getBackupInfo(userDataDir);return shell.openPath(info.dir)})
 ipcMain.handle('lan:device-info',event=>{assertSender(event);return {hostname:os.hostname()}})

 win.loadFile(path.join(root,'dist/index.html'))
})

app.on('before-quit',()=>{quitting=true;if(lanServer)void lanServer.stop()})
app.on('window-all-closed',()=>app.quit())
