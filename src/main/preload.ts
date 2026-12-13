import { contextBridge, ipcRenderer } from 'electron';
import type { AudioQuality, DownloadTask, SourcePluginInfo, Track } from '@core/types/media';

export interface QoreDesktopBridge {
  platform: NodeJS.Platform;
  minimize: () => Promise<void>;
  toggleMaximize: () => Promise<boolean>;
  close: () => Promise<void>;
  isMaximized: () => Promise<boolean>;
  onMaximizedChange: (cb: (maximized: boolean) => void) => () => void;
  getSystemDark: () => Promise<boolean>;
  capturePage: (filePath: string) => Promise<boolean>;

  // .meisource runtime
  listSources: () => Promise<SourcePluginInfo[]>;
  importSource: () => Promise<SourcePluginInfo | null>;
  toggleSource: (providerId: string, enabled: boolean) => Promise<boolean>;
  removeSource: (providerId: string) => Promise<boolean>;
  invokeSource: (providerId: string, operation: string, params?: Record<string, unknown>) => Promise<unknown>;
  updateSourceConfig: (providerId: string, patch: Record<string, string>) => Promise<boolean>;

  // Auth windows (QQ Music & NetEase QQ/WeChat/QR desktop web login)
  openWebLogin: (provider: 'qqmusic' | 'netease') => Promise<{ success: boolean; cookie: string; uin?: string }>;

  // NetEase direct adapter
  neteaseSession: () => Promise<{ loggedIn: boolean; nickname: string; userId: string; avatarUrl: string }>;
  neteaseSetCookie: (cookie: string) => Promise<boolean>;
  neteaseLogout: () => Promise<boolean>;
  neteaseSearch: (keyword: string) => Promise<Track[]>;
  neteaseToplists: () => Promise<any[]>;
  neteasePlaylist: (id: string) => Promise<any>;
  neteaseLyrics: (id: string) => Promise<{ lrc: string; tlyric?: string; romalrc?: string; yrc?: string }>;
  neteaseComments: (id: string) => Promise<{ hot: any[]; latest: any[] }>;
  neteasePlayUrl: (id: string) => Promise<string>;

  // Local music library
  pickLocalFolder: () => Promise<string | null>;
  scanLocalFolders: (dirs: string[]) => Promise<Track[]>;

  // Downloads
  listDownloads: () => Promise<DownloadTask[]>;
  getDownloadDir: () => Promise<string>;
  pickDownloadDir: () => Promise<string | null>;
  startDownload: (track: Track, url: string, quality: AudioQuality) => Promise<DownloadTask>;
  removeDownload: (id: string) => Promise<boolean>;

  // Desktop native enhancements
  toggleDesktopLyrics: (open?: boolean) => Promise<boolean>;
  setDesktopLyricsLock: (locked: boolean) => Promise<boolean>;
  updateDesktopLyrics: (payload: { line: string; translation?: string; title: string }) => void;
  onMediaKey: (cb: (action: 'playpause' | 'next' | 'prev') => void) => () => void;

  // Diagnostics & external links
  getLogs: () => Promise<string[]>;
  openExternal: (url: string) => Promise<void>;
}

const api: QoreDesktopBridge = {
  platform: process.platform,
  minimize: () => ipcRenderer.invoke('window:minimize'),
  toggleMaximize: () => ipcRenderer.invoke('window:toggle-maximize'),
  close: () => ipcRenderer.invoke('window:close'),
  isMaximized: () => ipcRenderer.invoke('window:is-maximized'),
  onMaximizedChange: (cb) => {
    const handler = (_e: Electron.IpcRendererEvent, maximized: boolean) => cb(maximized);
    ipcRenderer.on('window:maximized', handler);
    return () => ipcRenderer.removeListener('window:maximized', handler);
  },
  getSystemDark: () => ipcRenderer.invoke('system:dark-theme'),
  capturePage: (filePath) => ipcRenderer.invoke('dev:capture-page', filePath),

  listSources: () => ipcRenderer.invoke('sources:list'),
  importSource: () => ipcRenderer.invoke('sources:import'),
  toggleSource: (providerId, enabled) => ipcRenderer.invoke('sources:toggle', providerId, enabled),
  removeSource: (providerId) => ipcRenderer.invoke('sources:remove', providerId),
  invokeSource: (providerId, operation, params) => ipcRenderer.invoke('sources:invoke', providerId, operation, params ?? {}),
  updateSourceConfig: (providerId, patch) => ipcRenderer.invoke('sources:update-config', providerId, patch),

  openWebLogin: (provider) => ipcRenderer.invoke('auth:web-login', provider),

  neteaseSession: () => ipcRenderer.invoke('netease:session'),
  neteaseSetCookie: (cookie) => ipcRenderer.invoke('netease:set-cookie', cookie),
  neteaseLogout: () => ipcRenderer.invoke('netease:logout'),
  neteaseSearch: (keyword) => ipcRenderer.invoke('netease:search', keyword),
  neteaseToplists: () => ipcRenderer.invoke('netease:toplists'),
  neteasePlaylist: (id) => ipcRenderer.invoke('netease:playlist', id),
  neteaseLyrics: (id) => ipcRenderer.invoke('netease:lyrics', id),
  neteaseComments: (id) => ipcRenderer.invoke('netease:comments', id),
  neteasePlayUrl: (id) => ipcRenderer.invoke('netease:play-url', id),

  pickLocalFolder: () => ipcRenderer.invoke('local:pick-folder'),
  scanLocalFolders: (dirs) => ipcRenderer.invoke('local:scan', dirs),

  listDownloads: () => ipcRenderer.invoke('download:list'),
  getDownloadDir: () => ipcRenderer.invoke('download:dir'),
  pickDownloadDir: () => ipcRenderer.invoke('download:pick-dir'),
  startDownload: (track, url, quality) => ipcRenderer.invoke('download:start', track, url, quality),
  removeDownload: (id) => ipcRenderer.invoke('download:remove', id),

  toggleDesktopLyrics: (open) => ipcRenderer.invoke('desktop-lyrics:toggle', open),
  setDesktopLyricsLock: (locked) => ipcRenderer.invoke('desktop-lyrics:set-lock', locked),
  updateDesktopLyrics: (payload) => ipcRenderer.send('desktop-lyrics:update', payload),
  onMediaKey: (cb) => {
    const handler = (_e: Electron.IpcRendererEvent, action: 'playpause' | 'next' | 'prev') => cb(action);
    ipcRenderer.on('media:key', handler);
    return () => ipcRenderer.removeListener('media:key', handler);
  },

  getLogs: () => ipcRenderer.invoke('logs:list'),
  openExternal: (url) => ipcRenderer.invoke('system:open-external', url),
};

contextBridge.exposeInMainWorld('qoreDesktop', api);
