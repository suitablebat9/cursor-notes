import { readFile, open, rename, unlink, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
import {defaultShortcut,validShortcut} from './shortcut';
export type Note = {id:string;text:string;updated:number};
export type Data = {version:1;reopen:'resume'|'new';active:string;notes:Note[];trash?:Note[];shortcut?:string};
export type Cipher = {encrypt:(s:string)=>Promise<Buffer>;decrypt:(b:Buffer)=>Promise<string>};
export function fresh():Data { const id=randomUUID();return {version:1,reopen:'resume',active:id,notes:[{id,text:'',updated:Date.now()}],shortcut:defaultShortcut,trash:[]}; }
export function validate(value:unknown):Data {
 const d=value as Data;
 if(!d||d.version!==1||!['resume','new'].includes(d.reopen)||!Array.isArray(d.notes)||!d.notes.length||typeof d.active!=='string')throw Error('Invalid notes');
 const ids=new Set<string>();
 for(const n of d.notes){if(!n||typeof n.id!=='string'||ids.has(n.id)||typeof n.text!=='string'||!Number.isFinite(n.updated))throw Error('Invalid note');ids.add(n.id);}
 if(!ids.has(d.active))throw Error('Missing active note');
 if(d.shortcut!==undefined&&!validShortcut(d.shortcut))throw Error('Invalid shortcut');
 if(d.trash!==undefined&&(!Array.isArray(d.trash)||d.trash.some(n=>!n||typeof n.id!=='string'||typeof n.text!=='string'||!Number.isFinite(n.updated)||ids.has(n.id))))throw Error('Invalid trash');
 d.shortcut??=defaultShortcut;d.trash??=[];
 return d;
}
export class Store {
 data:Data=fresh();private tail:Promise<void>=Promise.resolve();
 constructor(public file:string,private cipher:Cipher){}
 async load(){try{this.data=validate(JSON.parse(await this.cipher.decrypt(await readFile(this.file))));}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;}}
 current(){return this.data.notes.find(n=>n.id===this.data.active)!;}
 edit(id:string,text:string){const n=this.data.notes.find(n=>n.id===id);if(!n)throw Error('Unknown note');n.text=text;n.updated=Date.now();}
 newNote(){const empty=this.data.notes.find(n=>!n.text.trim());if(empty){this.data.active=empty.id;return;}const n={id:randomUUID(),text:'',updated:Date.now()};this.data.notes.unshift(n);this.data.active=n.id;}
 reopen(){if(this.data.reopen==='new')this.newNote();}
 select(id:string){if(!this.data.notes.some(n=>n.id===id))throw Error('Unknown note');this.data.active=id;}
 delete(id:string){const n=this.data.notes.find(n=>n.id===id);if(!n)throw Error('Unknown note');(this.data.trash??=[]).push(n);this.data.notes=this.data.notes.filter(n=>n.id!==id);if(this.data.active===id){if(this.data.notes.length)this.data.active=this.data.notes[0].id;else this.newNote();}}
 undo(){const n=this.data.trash?.pop();if(n){this.data.notes.unshift(n);this.data.active=n.id;}}
 save(){
  const snapshot=JSON.stringify(this.data);
  const task=this.tail.catch(()=>{}).then(async()=>{
   const encrypted=await this.cipher.encrypt(snapshot);
   await mkdir(dirname(this.file),{recursive:true,mode:0o700});
   const temp=this.file+'.'+randomUUID()+'.tmp';
   try{const handle=await open(temp,'wx',0o600);try{await handle.writeFile(encrypted);await handle.sync();}finally{await handle.close();}await rename(temp,this.file);}finally{await unlink(temp).catch(()=>{});}
  });this.tail=task;return task;
 }
}
export function position(cursor:{x:number;y:number},area:{x:number;y:number;width:number;height:number},w:number,h:number){return {x:Math.max(area.x,Math.min(cursor.x+12,area.x+area.width-w)),y:Math.max(area.y,Math.min(cursor.y+16,area.y+area.height-h))};}
