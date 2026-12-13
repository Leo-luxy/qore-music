/**
 * Pure TypeScript unified media & source domain models.
 * Zero DOM / Node dependencies.
 */

export type AudioQuality = 'standard_128' | 'hq_320' | 'sq_flac' | 'hires';

export const QUALITY_LABELS: Record<AudioQuality, string> = {
  standard_128: '标准 128k',
  hq_320: 'HQ 320k',
  sq_flac: 'SQ 无损',
  hires: 'Hi-Res',
};

export const QUALITY_BADGE_SHORT: Record<AudioQuality, string> = {
  standard_128: '128k',
  hq_320: 'HQ',
  sq_flac: 'SQ',
  hires: 'Hi-Res',
};

export interface ArtistRef {
  id: string;
  name: string;
  avatarUrl?: string;
}

export interface AlbumRef {
  id: string;
  title: string;
  coverUrl?: string;
}

export interface Track {
  id: string;
  providerId: string; // 'qqmusic' | 'netease' | 'local' | custom
  title: string;
  artists: ArtistRef[];
  album: AlbumRef;
  durationMs: number;
  coverUrl: string;
  quality?: AudioQuality;
  availableQualities?: AudioQuality[];
  localPath?: string;
  liked?: boolean;
  /** Optional raw lyrics payload or metadata for instant offline/demo playback */
  lyricHint?: string;
}

export interface PlaylistSummary {
  id: string;
  providerId: string;
  title: string;
  description?: string;
  coverUrl: string;
  trackCount?: number;
  playCount?: number;
  creatorName?: string;
  isToplist?: boolean;
}

export interface PlaylistDetail extends PlaylistSummary {
  tracks: Track[];
}

export interface AlbumDetail {
  id: string;
  providerId: string;
  title: string;
  artistName: string;
  artistId?: string;
  coverUrl: string;
  publishDate?: string;
  description?: string;
  tracks: Track[];
}

export interface ArtistDetail {
  id: string;
  providerId: string;
  name: string;
  avatarUrl: string;
  bio?: string;
  followerCount?: number;
  hotTracks: Track[];
  albums: AlbumRef[];
}

export interface FeedHeroCard {
  id: string;
  title: string;
  subtitle?: string;
  badge?: string;
  artworkUrl: string;
  targetType: 'playlist' | 'everyday' | 'radio' | 'history' | 'album';
  targetId?: string;
  providerId: string;
}

export interface FeedSection {
  id: string;
  title: string;
  layout: 'hero' | 'tracks' | 'playlists' | 'albums';
  heroCards?: FeedHeroCard[];
  tracks?: Track[];
  playlists?: PlaylistSummary[];
  albums?: AlbumRef[];
}

export interface CommentItem {
  id: string;
  userNickname: string;
  userAvatarUrl: string;
  content: string;
  timeMs: number;
  likedCount: number;
  liked: boolean;
  replyCount: number;
  replies?: CommentItem[];
}

export interface SourcePluginInfo {
  id: string;
  providerId: string;
  name: string;
  author: string;
  version: string;
  description: string;
  enabled: boolean;
  builtIn: boolean;
  capabilities: string[];
  hasSession: boolean;
  accountNickname?: string;
}

export type PlayMode = 'list_loop' | 'single_loop' | 'shuffle';

export const EQUALIZER_BANDS_HZ = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000] as const;

export interface EqualizerPreset {
  id: string;
  name: string;
  gains: readonly number[]; // 10 bands, dB in [-12, +12]
}

export const EQUALIZER_PRESETS: readonly EqualizerPreset[] = [
  { id: 'flat', name: '关闭 / 平直', gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { id: 'pop', name: '流行 Pop', gains: [-1, 1.5, 3, 2.5, 1, -0.5, -1, 1, 2, 2.5] },
  { id: 'vocal', name: '清晰人声', gains: [-2, -1.5, -0.5, 1.5, 3.5, 4, 3, 1.5, 0, -1] },
  { id: 'bass', name: '低音增强', gains: [5.5, 4.5, 3.5, 2, 0.5, 0, 0, 0.5, 1, 1.5] },
  { id: 'rock', name: '摇滚 Rock', gains: [4, 3, 1.5, -0.5, -1.5, 0.5, 2.5, 3.5, 4, 3.5] },
  { id: 'jazz', name: '爵士 Jazz', gains: [2.5, 1.5, 0.5, 1.5, -1, -1, 0, 1.5, 2.5, 3] },
  { id: 'classical', name: '古典 Classical', gains: [3.5, 2.5, 1.5, 0.5, -0.5, -0.5, 0, 2, 3, 4] },
  { id: 'electronic', name: '电子 Electronic', gains: [4.5, 3.5, 1, -1, -1.5, 1, 2.5, 3.5, 4.5, 4] },
];

export interface DownloadTask {
  id: string;
  track: Track;
  quality: AudioQuality;
  status: 'queued' | 'downloading' | 'completed' | 'failed';
  progress: number; // 0..1
  filePath?: string;
  error?: string;
  createdAt: number;
}

export interface HistoryEntry {
  track: Track;
  playedAt: number;
}
