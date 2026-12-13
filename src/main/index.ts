import {
  app,
  BrowserWindow,
  dialog,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  nativeTheme,
  protocol,
  shell,
  Tray,
} from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { MeisourceRuntime } from './sourceRuntime';
import { NeteaseAdapter } from './neteaseAdapter';
import { openDesktopWebLogin } from './authWindows';
import { scanLocalDirectories } from './localLibrary';
import { DownloadManager } from './downloadManager';
import type { AudioQuality, Track } from '@core/types/media';

let mainWindow: BrowserWindow | null = null;
let lyricsWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let sourceRuntime: MeisourceRuntime;
let neteaseAdapter: NeteaseAdapter;
let downloadManager: DownloadManager;

const diagnosticLogs: string[] = [];
function logDiag(msg: string) {
  const line = `[${new Date().toISOString()}] ${msg}`;
  diagnosticLogs.push(line);
  if (diagnosticLogs.length > 400) diagnosticLogs.shift();
}

protocol.registerSchemesAsPrivileged([
  { scheme: 'qore-local', privileges: { standard: true, secure: true, stream: true, supportFetchAPI: true } },
]);

function getResourcesDir(): string {
  return app.isPackaged ? path.join(process.resourcesPath) : path.join(__dirname, '..', 'resources');
}

function createDesktopLyricsWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 680,
    height: 112,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: true,
    hasShadow: false,
    webPreferences: { nodeIntegration: false, contextIsolation: true },
  });

  const html = `<!DOCTYPE html><html><body style="margin:0;background:transparent;display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;font-family:-apple-system,'PingFang SC','Microsoft YaHei UI',sans-serif;-webkit-app-region:drag;user-select:none;text-align:center;padding:8px 18px;">
    <div id="line" style="font-size:24px;font-weight:800;color:#fff;text-shadow:0 2px 10px rgba(0,0,0,0.85),0 0 22px rgba(255,59,48,0.45);line-height:1.25;">Qore Music 桌面悬浮歌词</div>
    <div id="trans" style="font-size:14px;font-weight:600;color:rgba(255,255,255,0.86);text-shadow:0 1px 6px rgba(0,0,0,0.85);margin-top:4px;"></div>
  </body></html>`;
  win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
  win.on('closed', () => {
    lyricsWindow = null;
  });
  return win;
}

function createTray() {
  const iconPath = path.join(getResourcesDir(), process.platform === 'win32' ? 'icon.ico' : 'icon.png');
  if (!fs.existsSync(iconPath)) return;
  try {
    const img = nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 });
    tray = new Tray(img);
    tray.setToolTip('Qore Music');
    tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: '显示 Qore Music', click: () => mainWindow?.show() },
        { type: 'separator' },
        { label: '播放 / 暂停', click: () => mainWindow?.webContents.send('media:key', 'playpause') },
        { label: '下一首', click: () => mainWindow?.webContents.send('media:key', 'next') },
        { label: '上一首', click: () => mainWindow?.webContents.send('media:key', 'prev') },
        { type: 'separator' },
        {
          label: '桌面悬浮歌词',
          click: () => {
            if (lyricsWindow) {
              lyricsWindow.close();
            } else {
              lyricsWindow = createDesktopLyricsWindow();
            }
          },
        },
        { type: 'separator' },
        { label: '退出 Qore Music', click: () => app.quit() },
      ]),
    );
    tray.on('double-click', () => mainWindow?.show());
  } catch (err) {
    logDiag(`Tray init skipped: ${String(err)}`);
  }
}

function createWindow(): BrowserWindow {
  const isMac = process.platform === 'darwin';
  const captureMode = process.env.QORE_CAPTURE_MODE === '1';

  const win = new BrowserWindow({
    width: 1320,
    height: 840,
    minWidth: 960,
    minHeight: 640,
    show: false,
    backgroundColor: '#000000',
    icon: path.join(getResourcesDir(), process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
    frame: isMac,
    titleBarStyle: isMac ? 'hiddenInset' : 'hidden',
    ...(isMac ? { vibrancy: 'under-window', visualEffectState: 'active' } : {}),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webSecurity: true,
    },
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    win.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    win.loadFile(path.join(__dirname, '..', 'dist-renderer', 'index.html'));
  }

  win.once('ready-to-show', () => {
    win.show();
  });

  if (captureMode) {
    win.webContents.once('did-finish-load', async () => {
      const outDir = process.env.QORE_CAPTURE_DIR || path.join(__dirname, '..', 'captures');
      fs.mkdirSync(outDir, { recursive: true });
      const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
      const snap = async (name: string) => {
        await wait(550);
        const img = await win.webContents.capturePage();
        fs.writeFileSync(path.join(outDir, name), img.toPNG());
      };

      try {
        await wait(700);
        const suite = process.env.QORE_CAPTURE_SUITE || 'final';
        if (suite === 'final') {
          // 1. Home Light (resting capsule)
          await win.webContents.executeJavaScript(`window.__qoreDebug?.setTheme('light'); window.__qoreDebug?.setPlayerOpen(false); window.__qoreDebug?.setTab('home'); window.__qoreDebug?.setForcedLens(null); window.__qoreDebug?.setScrollTop(160);`);
          await snap('final_home_light.png');

          // 1b. Home Light + Lifted Convex Lens Droplet mid-drag between 发现 and 媒体库 (1:1 comparison with Android frame_1.9s / 3.1s!)
          await win.webContents.executeJavaScript(`window.__qoreDebug?.setForcedLens({ index: 1.42, velocityX: 0.65 });`);
          await snap('final_home_light_lens.png');

          // 2. Home Dark + Lifted Convex Lens
          await win.webContents.executeJavaScript(`window.__qoreDebug?.setTheme('dark'); window.__qoreDebug?.setForcedLens({ index: 0.78, velocityX: 0.8 });`);
          await snap('final_home_dark_lens.png');
          await win.webContents.executeJavaScript(`window.__qoreDebug?.setForcedLens(null);`);

          // 3. Fullscreen Tablet Player — Centered mode
          await win.webContents.executeJavaScript(`window.__qoreDebug?.setPlayerOpen(true, 'none');`);
          await snap('final_player_centered.png');

          // 4. Fullscreen Tablet Player — Dual-column Word-by-Word Karaoke Lyrics
          await win.webContents.executeJavaScript(`window.__qoreDebug?.setPlayerOpen(true, 'lyrics'); window.__qoreDebug?.setLyricDemoTime(18400);`);
          await snap('final_player_lyrics.png');

          // 5. Fullscreen Tablet Player — Dual-column Embedded Frosted Queue
          await win.webContents.executeJavaScript(`window.__qoreDebug?.setPlayerOpen(true, 'queue');`);
          await snap('final_player_queue.png');

          // 6. Explore / Discover
          await win.webContents.executeJavaScript(`window.__qoreDebug?.setPlayerOpen(false); window.__qoreDebug?.setTheme('light'); window.__qoreDebug?.setTab('find_music');`);
          await snap('final_explore.png');

          // 7. Library
          await win.webContents.executeJavaScript(`window.__qoreDebug?.setTab('library');`);
          await snap('final_library.png');

          // 8. Settings + 10-Band EQ
          await win.webContents.executeJavaScript(`window.__qoreDebug?.setTab('setting'); window.__qoreDebug?.setSettingsSection('equalizer');`);
          await snap('final_settings_eq.png');

          // 9. About + Liquid Glass Update Dialog
          await win.webContents.executeJavaScript(`window.__qoreDebug?.setSettingsSection('about'); window.__qoreDebug?.setDialogOpen(true);`);
          await snap('final_about_update.png');
        }
      } finally {
        app.quit();
      }
    });
  }

  win.on('maximize', () => win.webContents.send('window:maximized', true));
  win.on('unmaximize', () => win.webContents.send('window:maximized', false));

  return win;
}

function registerIpc() {
  ipcMain.handle('window:minimize', () => mainWindow?.minimize());
  ipcMain.handle('window:toggle-maximize', () => {
    if (!mainWindow) return false;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
      return false;
    }
    mainWindow.maximize();
    return true;
  });
  ipcMain.handle('window:close', () => mainWindow?.close());
  ipcMain.handle('window:is-maximized', () => mainWindow?.isMaximized() ?? false);
  ipcMain.handle('system:dark-theme', () => nativeTheme.shouldUseDarkColors);
  ipcMain.handle('system:open-external', (_e, url: string) => shell.openExternal(url));
  ipcMain.handle('logs:list', () => [...diagnosticLogs]);

  ipcMain.handle('dev:capture-page', async (_event, filePath: string) => {
    if (!mainWindow) return false;
    const image = await mainWindow.webContents.capturePage();
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, image.toPNG());
    return true;
  });

  // .meisource runtime
  ipcMain.handle('sources:list', () => sourceRuntime.listPlugins());
  ipcMain.handle('sources:import', async () => {
    const res = await dialog.showOpenDialog({
      title: '导入 .meisource 音源包',
      filters: [{ name: 'MeiloX Source', extensions: ['meisource', 'zip'] }],
      properties: ['openFile'],
    });
    if (res.canceled || !res.filePaths[0]) return null;
    logDiag(`Imported source: ${res.filePaths[0]}`);
    return sourceRuntime.importMeisource(res.filePaths[0]);
  });
  ipcMain.handle('sources:toggle', (_e, providerId: string, enabled: boolean) =>
    sourceRuntime.setPluginEnabled(providerId, enabled),
  );
  ipcMain.handle('sources:remove', (_e, providerId: string) => sourceRuntime.removePlugin(providerId));
  ipcMain.handle('sources:update-config', (_e, providerId: string, patch: Record<string, string>) =>
    sourceRuntime.updateConfig(providerId, patch),
  );
  ipcMain.handle('sources:invoke', async (_e, providerId: string, op: string, params: Record<string, unknown>) => {
    logDiag(`source.invoke ${providerId}/${op}`);
    return sourceRuntime.invoke(providerId, op, params);
  });

  // Web login windows (QQ Music & NetEase)
  ipcMain.handle('auth:web-login', async (_e, provider: 'qqmusic' | 'netease') => {
    const result = await openDesktopWebLogin(provider, mainWindow);
    if (result.success) {
      if (provider === 'netease') {
        neteaseAdapter.setCookie(result.cookie);
      } else {
        sourceRuntime.updateConfig('qqmusic', {
          cookie: result.cookie,
          ...(result.uin ? { uin: result.uin } : {}),
        });
      }
      logDiag(`Desktop web login succeeded for ${provider}`);
    }
    return result;
  });

  // NetEase direct adapter
  ipcMain.handle('netease:session', () => neteaseAdapter.getSession());
  ipcMain.handle('netease:set-cookie', (_e, cookie: string) => {
    neteaseAdapter.setCookie(cookie);
    return true;
  });
  ipcMain.handle('netease:logout', () => {
    neteaseAdapter.logout();
    return true;
  });
  ipcMain.handle('netease:search', (_e, keyword: string) => neteaseAdapter.searchTracks(keyword));
  ipcMain.handle('netease:toplists', () => neteaseAdapter.getToplists());
  ipcMain.handle('netease:playlist', (_e, id: string) => neteaseAdapter.getPlaylistDetail(id));
  ipcMain.handle('netease:lyrics', (_e, id: string) => neteaseAdapter.getLyrics(id));
  ipcMain.handle('netease:comments', (_e, id: string) => neteaseAdapter.getComments(id));
  ipcMain.handle('netease:play-url', (_e, id: string) => neteaseAdapter.resolvePlayUrl(id));

  // Local music library
  ipcMain.handle('local:pick-folder', async () => {
    const res = await dialog.showOpenDialog({
      title: '选择本地音乐目录',
      properties: ['openDirectory'],
    });
    return res.canceled ? null : res.filePaths[0] ?? null;
  });
  ipcMain.handle('local:scan', (_e, dirs: string[]) => {
    const tracks = scanLocalDirectories(dirs);
    logDiag(`Local scan found ${tracks.length} tracks across ${dirs.length} dirs`);
    return tracks;
  });

  // Downloads
  ipcMain.handle('download:list', () => downloadManager.listTasks());
  ipcMain.handle('download:dir', () => downloadManager.getDirectory());
  ipcMain.handle('download:pick-dir', async () => {
    const res = await dialog.showOpenDialog({ title: '选择下载保存目录', properties: ['openDirectory'] });
    if (res.canceled || !res.filePaths[0]) return null;
    downloadManager.setDirectory(res.filePaths[0]);
    return res.filePaths[0];
  });
  ipcMain.handle('download:start', (_e, track: Track, url: string, quality: AudioQuality) =>
    downloadManager.downloadTrack(track, url, quality),
  );
  ipcMain.handle('download:remove', (_e, id: string) => {
    downloadManager.removeTask(id);
    return true;
  });

  // Desktop floating lyrics
  ipcMain.handle('desktop-lyrics:toggle', (_e, open?: boolean) => {
    const shouldOpen = open ?? !lyricsWindow;
    if (shouldOpen && !lyricsWindow) {
      lyricsWindow = createDesktopLyricsWindow();
      return true;
    }
    if (!shouldOpen && lyricsWindow) {
      lyricsWindow.close();
      lyricsWindow = null;
      return false;
    }
    return Boolean(lyricsWindow);
  });
  ipcMain.handle('desktop-lyrics:set-lock', (_e, locked: boolean) => {
    if (lyricsWindow) {
      lyricsWindow.setIgnoreMouseEvents(locked, { forward: true });
    }
    return locked;
  });
  ipcMain.on('desktop-lyrics:update', (_e, payload: { line: string; translation?: string }) => {
    if (!lyricsWindow || lyricsWindow.isDestroyed()) return;
    lyricsWindow.webContents
      .executeJavaScript(
        `document.getElementById('line').textContent=${JSON.stringify(payload.line || 'Qore Music')};document.getElementById('trans').textContent=${JSON.stringify(payload.translation || '')};`,
      )
      .catch(() => {});
  });
}

app.whenReady().then(() => {
  // Stream local audio files safely
  protocol.handle('qore-local', (req) => {
    const encodedPath = req.url.replace(/^qore-local:\/\/file\//i, '');
    const decodedPath = decodeURIComponent(encodedPath);
    return fetch(pathToFileURL(decodedPath).toString());
  });

  sourceRuntime = new MeisourceRuntime(getResourcesDir());
  neteaseAdapter = new NeteaseAdapter();
  downloadManager = new DownloadManager();
  logDiag(`Qore Music Desktop v1.1.0 initialized. Loaded ${sourceRuntime.listPlugins().length} .meisource plugin(s).`);

  registerIpc();
  mainWindow = createWindow();

  if (process.env.QORE_CAPTURE_MODE !== '1') {
    createTray();
    try {
      globalShortcut.register('MediaPlayPause', () => mainWindow?.webContents.send('media:key', 'playpause'));
      globalShortcut.register('MediaNextTrack', () => mainWindow?.webContents.send('media:key', 'next'));
      globalShortcut.register('MediaPreviousTrack', () => mainWindow?.webContents.send('media:key', 'prev'));
    } catch {}
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      mainWindow = createWindow();
    }
  });
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
