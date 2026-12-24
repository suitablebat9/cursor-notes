import { app, BrowserWindow, Tray, Menu, nativeImage, globalShortcut, screen, ipcMain, safeStorage, dialog } from 'electron';
import { join } from 'node:path';
import { existsSync, writeFileSync } from 'node:fs';
import { Store, position } from './store';
import {defaultShortcut,shortcutLabel,changeShortcut} from './shortcut';
import {configureIdentity} from './identity';
const testRoot=process.env.CURSOR_KEEP_TEST_DIR??process.env.CURSOR_NOTES_TEST_DIR;
const test=process.argv.includes('--self-test')&&Boolean(testRoot);
if(!configureIdentity(app,testRoot)){app.quit();}else{
let win:BrowserWindow,tray:Tray,store:Store,timer:ReturnType<typeof setTimeout>|undefined,closing=false,ready=false;
let saveError=false;
let recording=false;
function binding(){return store.data.shortcut??defaultShortcut;}
function restoreShortcut(){if(recording){recording=false;globalShortcut.register(binding(),open);win.webContents.send('recording-ended');menu();status();}}
const cipher={encrypt:(s:string)=>safeStorage.encryptStringAsync(s),decrypt:async(b:Buffer)=>(await safeStorage.decryptStringAsync(b)).result};
function state(){return structuredClone(store.data);}
function update(){win.webContents.send('state',state());}
async function flush(){clearTimeout(timer);timer=undefined;try{await store.save();saveError=false;win?.webContents.send('saved');}catch(e){saveError=true;win?.webContents.send('storage-error');throw e;}}
function schedule(){clearTimeout(timer);timer=setTimeout(()=>void flush().catch(()=>{}),180);}
function trusted(e:Electron.IpcMainInvokeEvent){if(e.sender!==win.webContents||e.senderFrame!==win.webContents.mainFrame)throw Error('Untrusted sender');}
async function hide(){restoreShortcut();await flush();win.hide();}
async function toggle(){if(!ready)return;if(win.isVisible()){await hide();return;}store.reopen();await flush();const cursor=screen.getCursorScreenPoint(),area=screen.getDisplayNearestPoint(cursor).workArea,w=Math.min(350,area.width),h=Math.min(390,area.height);win.setBounds({...position(cursor,area,w,h),width:w,height:h});win.setVisibleOnAllWorkspaces(true,{visibleOnFullScreen:true});update();win.show();app.focus({steal:true});win.focus();win.webContents.send('focus-editor');}
function open(){void toggle().catch(()=>{if(win){win.show();win.webContents.send('storage-error');}});}
function menu(){const items:Electron.MenuItemConstructorOptions[]=[{label:'Open notes   '+shortcutLabel(binding()),click:open},{label:'Start at login',type:'checkbox',checked:app.getLoginItemSettings().openAtLogin,click:item=>{app.setLoginItemSettings({openAtLogin:item.checked});menu();status();}},{type:'separator'},{label:'Quit Cursor Keep',accelerator:recording?undefined:'CommandOrControl+Q',click:()=>app.quit()}];tray.setToolTip('Cursor Keep · '+shortcutLabel(binding()));tray.setContextMenu(Menu.buildFromTemplate(items));Menu.setApplicationMenu(Menu.buildFromTemplate([{label:'Cursor Keep',submenu:items},{role:'editMenu'}]));}
function status(){writeFileSync(join(app.getPath('userData'),'status.json'),JSON.stringify({shortcut:globalShortcut.isRegistered(binding()),binding:binding(),login:app.getLoginItemSettings().openAtLogin,bounds:win.getBounds(),saveError}),{mode:0o600});}
app.on('window-all-closed',()=>{});app.on('second-instance',open);app.on('activate',()=>{if(ready&&!win.isVisible())open();});app.on('will-quit',()=>globalShortcut.unregisterAll());
app.on('before-quit',event=>{if(closing||!ready)return;event.preventDefault();void flush().then(()=>{closing=true;app.quit();}).catch(()=>{win.show();dialog.showMessageBox(win,{type:'error',message:'Your note hasn’t been saved.',detail:'Keep Cursor Keep open and retry saving. Your text is still in the editor.',buttons:['Keep open']});});});
app.whenReady().then(async()=>{
 app.dock?.hide();
 if(!await safeStorage.isAsyncEncryptionAvailable())throw Error('Keychain unavailable');
 store=new Store(join(app.getPath('userData'),'notes.encrypted'),cipher);await store.load();
 win=new BrowserWindow({width:350,height:390,show:false,frame:false,resizable:false,skipTaskbar:true,alwaysOnTop:true,roundedCorners:true,transparent:true,vibrancy:'popover',visualEffectState:'active',backgroundColor:'#00000000',webPreferences:{preload:join(app.getAppPath(),'dist/preload.cjs'),sandbox:true,contextIsolation:true,nodeIntegration:false}});
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}));win.webContents.on('will-navigate',e=>e.preventDefault());win.webContents.session.setPermissionRequestHandler((_w,_p,cb)=>cb(false));win.webContents.session.webRequest.onBeforeRequest((d,cb)=>cb({cancel:/^https?:/i.test(d.url)}));
 win.on('blur',()=>{if(!test)void hide().catch(()=>{win.show();});});
 const handlers:Record<string,(...args:any[])=>unknown>={state:()=>state(),edit:(id:unknown,text:unknown)=>{if(typeof id!=='string'||typeof text!=='string')throw Error('Invalid edit');store.edit(id,text);schedule();},flush:()=>flush(),retry:()=>flush(),hide:()=>hide(),new:()=>{store.newNote();schedule();return state();},select:async(id:unknown)=>{if(typeof id!=='string')throw Error('Invalid id');store.select(id);await flush();return state();},setting:async(mode:unknown)=>{if(mode!=='new'&&mode!=='resume')throw Error('Invalid setting');store.data.reopen=mode;await flush();return state();}};
 for(const [name,fn]of Object.entries(handlers))ipcMain.handle(name,(e,...args)=>{trusted(e);return fn(...args);});
 ipcMain.handle('delete',(e,id)=>{trusted(e);if(typeof id!=='string')throw Error('Invalid note');store.delete(id);schedule();return state();});
 ipcMain.handle('undo',e=>{trusted(e);store.undo();schedule();return state();});
 ipcMain.handle('record-shortcut',e=>{trusted(e);recording=true;globalShortcut.unregister(binding());menu();});
 ipcMain.handle('cancel-shortcut',e=>{trusted(e);restoreShortcut();menu();});
 ipcMain.handle('shortcut',async(e,next)=>{trusted(e);const old=binding();try{await changeShortcut(old,next,{register:key=>globalShortcut.isRegistered(key)||globalShortcut.register(key,open),unregister:key=>globalShortcut.unregister(key)},async()=>{store.data.shortcut=next;try{await flush();}catch(err){store.data.shortcut=old;throw err;}});recording=false;menu();status();return {state:state()};}catch(err){restoreShortcut();menu();return {error:(err as Error).message};}});
 await win.loadURL('data:text/html;charset=utf-8,%20');
 tray=new Tray(nativeImage.createFromDataURL('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAIElEQVQ4T2NkYGD4z0ABYBw1gGE0DBgNw4DRMBgNgwEAfAEf8JqZoQAAAABJRU5ErkJggg=='));tray.setTitle('✎');tray.setToolTip('Cursor Keep · ⌘⇧N');menu();
 const registered=globalShortcut.register(binding(),open);
 if(!registered)dialog.showErrorBox('Shortcut unavailable',shortcutLabel(binding())+' is in use. Open Cursor Keep from the menu bar to change it in Settings.');
 const marker=join(app.getPath('userData'),'configured');if(!testRoot&&!existsSync(marker)){app.setLoginItemSettings({openAtLogin:true});writeFileSync(marker,'1',{mode:0o600});menu();}
 ready=true;status();
 if(test){await selfTest();return;}
 if(!app.getLoginItemSettings().wasOpenedAtLogin)await toggle();
}).catch(()=>{dialog.showErrorBox('Cursor Keep couldn’t open','Saved notes have been preserved. Check Keychain access and reopen the app.');closing=true;app.quit();});
async function selfTest(){
 const assertions:Record<string,boolean>={};const wait=()=>new Promise(r=>setTimeout(r,300));
 await toggle();await wait();
 assertions.shortcut=globalShortcut.isRegistered('CommandOrControl+Shift+N');
 assertions.focus=await win.webContents.executeJavaScript('document.activeElement===document.querySelector("textarea")');
 await win.webContents.executeJavaScript(`document.querySelector('[aria-label="New note · ⌘N"]').click();document.querySelector('textarea').value='Immediate first keystrokes';document.querySelector('textarea').dispatchEvent(new Event('input',{bubbles:true}));`);await wait();assertions.immediateNewInput=store.current().text==='Immediate first keystrokes';
 await win.webContents.executeJavaScript(`document.querySelector('textarea').value='A thought, captured.\\n\\nNo save button. Just keep writing.';document.querySelector('textarea').dispatchEvent(new Event('input',{bubbles:true}));`);await wait();await flush();
 const check=new Store(store.file,cipher);await check.load();assertions.encryptedRoundtrip=check.current().text===store.current().text&&check.current().text.includes('captured');
 await win.webContents.executeJavaScript(`document.querySelector('[aria-label="Notes"]').click()`);await wait();assertions.freshList=await win.webContents.executeJavaScript(`document.querySelector('.list').textContent.includes('A thought, captured.')`);win.webContents.send('focus-editor');
 const original=store.data.active;await hide();await toggle();await wait();assertions.resume=store.data.active===original;
 await win.webContents.executeJavaScript(`document.querySelector('[aria-label="Settings"]').click();document.querySelector('select').value='new';document.querySelector('select').dispatchEvent(new Event('change'));`);await wait();await hide();await toggle();await wait();assertions.newMode=store.data.active!==original&&store.current().text===''&&store.data.notes.some(n=>n.id===original);const blank=store.data.active;await hide();await toggle();assertions.noEmptyDuplicates=store.data.active===blank;
 store.select(original);store.data.reopen='resume';await flush();update();win.webContents.send('focus-editor');await wait();
 const c=screen.getCursorScreenPoint(),a=screen.getDisplayNearestPoint(c).workArea,b=win.getBounds();assertions.cursorBounds=b.x>=a.x&&b.y>=a.y&&b.x+b.width<=a.x+a.width&&b.y+b.height<=a.y+a.height;
 const loaded=new Store(store.file,cipher);await loaded.load();assertions.settingPersisted=loaded.data.reopen==='resume';
 await win.webContents.executeJavaScript(`document.querySelector('[aria-label="Notes"]').click()`);await wait();const deleteId=store.data.active;await win.webContents.executeJavaScript(`document.querySelector('.note[aria-pressed="true"]').parentElement.querySelector('.delete').click()`);await wait();assertions.deleteViaIcon=!store.data.notes.some(n=>n.id===deleteId)&&store.data.trash?.some(n=>n.id===deleteId)===true;await flush();const deletedReload=new Store(store.file,cipher);await deletedReload.load();assertions.deletePersists=!deletedReload.data.notes.some(n=>n.id===deleteId);await win.webContents.executeJavaScript(`document.querySelector('[aria-label="Undo delete"]').click()`);await wait();assertions.undoDelete=store.data.notes.some(n=>n.id===deleteId);win.webContents.send('focus-editor');
 await win.webContents.executeJavaScript(`document.querySelector('[aria-label="Settings"]').click();document.querySelector('#shortcut').click()`);await wait();await win.webContents.executeJavaScript(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'j',code:'KeyJ',metaKey:true,shiftKey:true,bubbles:true}))`);await wait();assertions.customShortcut=globalShortcut.isRegistered('CommandOrControl+Shift+J')&&store.data.shortcut==='CommandOrControl+Shift+J'&&!globalShortcut.isRegistered(defaultShortcut);await flush();const shortcutReload=new Store(store.file,cipher);await shortcutReload.load();assertions.shortcutPersists=shortcutReload.data.shortcut==='CommandOrControl+Shift+J';
 await win.webContents.executeJavaScript(`document.querySelector('#shortcut').click()`);await wait();await win.webContents.executeJavaScript(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'n',code:'KeyN',metaKey:true,shiftKey:true,bubbles:true}))`);await wait();assertions.shortcutRestore=globalShortcut.isRegistered(defaultShortcut);win.webContents.send('focus-editor');await wait();
 writeFileSync(join(testRoot!,'popup.png'),(await win.webContents.capturePage()).toPNG());writeFileSync(join(testRoot!,'results.json'),JSON.stringify({assertions,bounds:b},null,2));
 if(!process.argv.includes('--keep-open'))app.quit();
}
}
