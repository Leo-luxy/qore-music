import { BrowserWindow } from 'electron';

export interface WebLoginResult {
  success: boolean;
  provider: 'qqmusic' | 'netease';
  cookie: string;
  uin?: string;
}

/**
 * Opens an isolated Electron desktop login window for QQ Music or NetEase Cloud Music
 * (supports QQ, WeChat, QR code, and phone/email web login) and automatically extracts
 * authenticated session cookies (`MUSIC_U` for NetEase; `qm_keyst`/`qqmusic_key`/`uin` for QQ Music).
 */
export function openDesktopWebLogin(
  provider: 'qqmusic' | 'netease',
  parent?: BrowserWindow | null,
): Promise<WebLoginResult> {
  return new Promise((resolve) => {
    const partition = `persist:qore-login-${provider}`;
    const loginWin = new BrowserWindow({
      width: 980,
      height: 700,
      parent: parent ?? undefined,
      modal: false,
      title: provider === 'qqmusic' ? 'QQ 音乐登录（支持 QQ / 微信扫码）' : '网易云音乐登录（支持 QQ / 微信 / 扫码）',
      autoHideMenuBar: true,
      webPreferences: {
        partition,
        nodeIntegration: false,
        contextIsolation: true,
      },
    });

    const targetUrl = provider === 'qqmusic' ? 'https://y.qq.com/' : 'https://music.163.com/';
    let resolved = false;

    const checkCookies = async () => {
      if (resolved || loginWin.isDestroyed()) return;
      try {
        const domainFilter = provider === 'qqmusic' ? 'qq.com' : '163.com';
        const cookies = await loginWin.webContents.session.cookies.get({});
        const relevant = cookies.filter((c) => (c.domain ?? '').includes(domainFilter));
        const map = new Map(relevant.map((c) => [c.name, c.value]));

        if (provider === 'netease' && map.get('MUSIC_U')) {
          resolved = true;
          const cookieStr = relevant.map((c) => `${c.name}=${c.value}`).join('; ');
          loginWin.close();
          resolve({ success: true, provider, cookie: cookieStr });
        } else if (
          provider === 'qqmusic' &&
          (map.get('qm_keyst') || map.get('qqmusic_key')) &&
          (map.get('uin') || map.get('wxuin'))
        ) {
          resolved = true;
          const cookieStr = relevant.map((c) => `${c.name}=${c.value}`).join('; ');
          const rawUin = (map.get('uin') || map.get('wxuin') || '').replace(/^[oO]0*/, '');
          loginWin.close();
          resolve({ success: true, provider, cookie: cookieStr, uin: rawUin });
        }
      } catch {
        // Ignore transient cookie errors during redirects
      }
    };

    const interval = setInterval(checkCookies, 1200);
    loginWin.webContents.on('did-navigate', checkCookies);
    loginWin.webContents.on('did-navigate-in-page', checkCookies);

    loginWin.on('closed', () => {
      clearInterval(interval);
      if (!resolved) {
        resolved = true;
        resolve({ success: false, provider, cookie: '' });
      }
    });

    loginWin.loadURL(targetUrl);
  });
}
