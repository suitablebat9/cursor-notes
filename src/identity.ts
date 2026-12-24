import { join } from 'node:path';

// Electron derives the macOS Safe Storage service/account from its internal app name.
// Keep the old identity and profile directory so both versions share the same key and lock.
export const legacyName = 'Cursor Notes';

type IdentityApp = {
  setName(name: string): void;
  getPath(name: 'appData'): string;
  setPath(name: 'userData', path: string): void;
  requestSingleInstanceLock(): boolean;
};

export function configureIdentity(app: IdentityApp, testRoot?: string): boolean {
  app.setName(legacyName);
  app.setPath('userData', testRoot ?? join(app.getPath('appData'), legacyName));
  return app.requestSingleInstanceLock();
}
