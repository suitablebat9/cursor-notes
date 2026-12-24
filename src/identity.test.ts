import { test, expect } from 'bun:test';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { configureIdentity, legacyName } from './identity';
import { Store } from './store';

test('renamed app configures the original keychain identity and profile before the singleton lock', () => {
 const calls: string[] = [];
 const fake = {
  setName(name: string) {calls.push('name:'+name);},
  getPath(name: 'appData') {calls.push('get:'+name);return '/example/appdata';},
  setPath(name: 'userData', path: string) {calls.push('set:'+name+':'+path);},
  requestSingleInstanceLock() {calls.push('lock');return false;},
 };
 expect(configureIdentity(fake)).toBe(false);
 expect(calls).toEqual(['name:Cursor Notes','get:appData','set:userData:/example/appdata/Cursor Notes','lock']);
 calls.length=0;
 expect(configureIdentity(fake,'/example/isolated-profile')).toBe(false);
 expect(calls).toEqual(['name:Cursor Notes','set:userData:/example/isolated-profile','lock']);
});

test('synthetic encrypted legacy profile keeps notes, trash, shortcut, and marker', async () => {
 const root=await mkdtemp(join(tmpdir(),'cursor-keep-identity-test-'));
 try {
  const key=randomBytes(32);
  // Test-only cipher; neither this key nor this profile accesses macOS Keychain.
  const cipher={
   encrypt:async(text:string)=>{const iv=randomBytes(12);const c=createCipheriv('aes-256-gcm',key,iv);const bytes=Buffer.concat([c.update(text,'utf8'),c.final()]);return Buffer.concat([iv,c.getAuthTag(),bytes]);},
   decrypt:async(bytes:Buffer)=>{const d=createDecipheriv('aes-256-gcm',key,bytes.subarray(0,12));d.setAuthTag(bytes.subarray(12,28));return Buffer.concat([d.update(bytes.subarray(28)),d.final()]).toString('utf8');},
  };
  const oldDir=join(root,legacyName);
  const legacy=new Store(join(oldDir,'notes.encrypted'),cipher);
  legacy.edit(legacy.data.active,'synthetic retained note');
  legacy.newNote();legacy.edit(legacy.data.active,'synthetic deleted note');legacy.delete(legacy.data.active);
  legacy.data.shortcut='CommandOrControl+Shift+J';legacy.data.reopen='new';await legacy.save();
  await writeFile(join(oldDir,'configured'),'1',{mode:0o600});
  const prior=await readFile(legacy.file);
  let userData='';let internalName='';
  expect(configureIdentity({setName(name){internalName=name;},getPath(){return root;},setPath(_name,path){userData=path;},requestSingleInstanceLock(){return true;}})).toBe(true);
  expect(internalName).toBe(legacyName);expect(userData).toBe(oldDir);
  const renamed=new Store(join(userData,'notes.encrypted'),cipher);await renamed.load();
  expect(renamed.data).toEqual(legacy.data);expect(await readFile(legacy.file)).toEqual(prior);
  expect(await readFile(join(userData,'configured'),'utf8')).toBe('1');
  renamed.undo();await renamed.save();
  const reopen=new Store(legacy.file,cipher);await reopen.load();
  expect(reopen.current().text).toBe('synthetic deleted note');expect(reopen.data.shortcut).toBe('CommandOrControl+Shift+J');
  const fresh=new Store(join(root,'fresh','notes.encrypted'),cipher);await fresh.load();expect(fresh.current().text).toBe('');await fresh.save();
  const freshReopen=new Store(fresh.file,cipher);await freshReopen.load();expect(freshReopen.current().text).toBe('');
 } finally {await rm(root,{recursive:true,force:true});}
});
