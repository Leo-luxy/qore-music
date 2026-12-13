/**
 * Pure TypeScript navigation domain model — 1:1 port of MeloXNavigation.kt & Screen.kt.
 * Zero DOM / Node dependencies so it can be shared across Electron (Win/macOS) and HarmonyOS NEXT (ArkTS).
 */

export type PrimaryTabId = 'home' | 'find_music' | 'library' | 'setting';

export type ShellTabId = PrimaryTabId | 'search';

export type LibraryPageId =
  | 'songs'
  | 'playlists'
  | 'albums'
  | 'artists'
  | 'podcasts'
  | 'downloads'
  | 'cloud'
  | 'history'
  | 'local';

export type ScreenRoute =
  | 'home'
  | 'find_music'
  | 'library'
  | 'setting'
  | 'search'
  | 'search_result'
  | 'playlist'
  | 'album'
  | 'artist'
  | 'comment'
  | 'song_wiki'
  | 'podcast'
  | 'cloud_music'
  | 'history'
  | 'local_music'
  | 'download_manage'
  | 'listen_together'
  | 'song_recognition'
  | 'account_home'
  | 'about'
  | 'log';

export interface TabDefinition {
  id: PrimaryTabId;
  route: ScreenRoute;
  label: string;
  symbol: 'house' | 'safari' | 'library' | 'settings';
}

export const DEFAULT_PRIMARY_TABS: readonly TabDefinition[] = [
  { id: 'home', route: 'home', label: '首页', symbol: 'house' },
  { id: 'find_music', route: 'find_music', label: '发现', symbol: 'safari' },
  { id: 'library', route: 'library', label: '媒体库', symbol: 'library' },
  { id: 'setting', route: 'setting', label: '设置', symbol: 'settings' },
] as const;
