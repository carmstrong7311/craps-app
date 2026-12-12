/**
 * iOS (Capacitor) implementations of the platform hooks. Loaded only inside
 * the native app, so the web bundle never pays for it.
 *
 * - Haptics: Capacitor Haptics (impacts and notification feedback).
 * - Exports: written to the cache directory, then the native share sheet.
 * - Storage: Preferences for small items, Filesystem (app data) for sessions.
 * - Chrome: dark status bar over the web view; splash hidden once data loads.
 */
import { Capacitor } from '@capacitor/core';
import type { SavedSession } from '../history/record';
import { setHapticsImpl } from './feedback';
import { setFileSaver } from './files';
import { setStorage, type AppStorage } from './storage';

export const isNative = () => Capacitor.isNativePlatform();

const SESSIONS_DIR = 'sessions';

async function nativeStorage(): Promise<AppStorage> {
  const { Preferences } = await import('@capacitor/preferences');
  const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem');
  const file = (id: string) => `${SESSIONS_DIR}/${encodeURIComponent(id)}.json`;
  const ensureDir = async () => {
    try {
      await Filesystem.mkdir({ path: SESSIONS_DIR, directory: Directory.Data, recursive: true });
    } catch {
      /* exists */
    }
  };
  const read = async (path: string): Promise<SavedSession | undefined> => {
    try {
      const r = await Filesystem.readFile({ path, directory: Directory.Data, encoding: Encoding.UTF8 });
      return JSON.parse(r.data as string) as SavedSession;
    } catch {
      return undefined;
    }
  };
  return {
    async getItem<T>(key: string) {
      const { value } = await Preferences.get({ key });
      return value == null ? undefined : (JSON.parse(value) as T);
    },
    async setItem(key, value) {
      await Preferences.set({ key, value: JSON.stringify(value) });
    },
    async listSessions() {
      await ensureDir();
      const { files } = await Filesystem.readdir({ path: SESSIONS_DIR, directory: Directory.Data });
      const all = await Promise.all(
        files.filter((f) => f.name.endsWith('.json')).map((f) => read(`${SESSIONS_DIR}/${f.name}`)),
      );
      return all.filter((s): s is SavedSession => !!s).sort((a, b) => b.startedAt - a.startedAt);
    },
    getSession: (id) => read(file(id)),
    async putSession(s) {
      await ensureDir();
      await Filesystem.writeFile({
        path: file(s.id),
        directory: Directory.Data,
        data: JSON.stringify(s),
        encoding: Encoding.UTF8,
      });
    },
    async deleteSession(id) {
      await Filesystem.deleteFile({ path: file(id), directory: Directory.Data }).catch(() => undefined);
    },
    async clearSessions() {
      await Filesystem.rmdir({ path: SESSIONS_DIR, directory: Directory.Data, recursive: true }).catch(
        () => undefined,
      );
    },
  };
}

const blobToBase64 = (blob: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(',')[1] ?? '');
    r.onerror = () => rej(r.error);
    r.readAsDataURL(blob);
  });

/** Install the native implementations. Call before `boot()`. */
export async function installNative(): Promise<void> {
  if (!isNative()) return;
  const [{ Haptics, ImpactStyle, NotificationType }, { Share }, { Filesystem, Directory }] =
    await Promise.all([
      import('@capacitor/haptics'),
      import('@capacitor/share'),
      import('@capacitor/filesystem'),
    ]);

  setHapticsImpl({
    haptic(kind) {
      if (kind === 'success') void Haptics.notification({ type: NotificationType.Success });
      else if (kind === 'warning') void Haptics.notification({ type: NotificationType.Warning });
      else void Haptics.impact({ style: kind === 'light' ? ImpactStyle.Light : ImpactStyle.Medium });
    },
  });

  setFileSaver({
    async save(name, blob) {
      const { uri } = await Filesystem.writeFile({
        path: name,
        directory: Directory.Cache,
        data: await blobToBase64(blob),
      });
      await Share.share({ title: name, files: [uri] });
    },
  });

  setStorage(await nativeStorage());

  const { StatusBar, Style } = await import('@capacitor/status-bar');
  await StatusBar.setStyle({ style: Style.Dark }).catch(() => undefined);
  document.documentElement.classList.add('native');
}

/** Hide the native splash once the first screen has rendered. */
export async function nativeReady(): Promise<void> {
  if (!isNative()) return;
  const { SplashScreen } = await import('@capacitor/splash-screen');
  await SplashScreen.hide({ fadeOutDuration: 250 }).catch(() => undefined);
}
