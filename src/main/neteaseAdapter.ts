import fs from 'node:fs';
import path from 'node:path';
import { app } from 'electron';
import type { CommentItem, PlaylistDetail, PlaylistSummary, Track } from '@core/types/media';

interface NeteaseState {
  cookie: string;
  nickname?: string;
  userId?: string;
  avatarUrl?: string;
}

const HEADERS_BASE = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
  Referer: 'https://music.163.com/',
};

export class NeteaseAdapter {
  private stateFile: string;
  private state: NeteaseState = { cookie: '' };

  constructor(userDataDir?: string) {
    const dir = path.join(userDataDir ?? app.getPath('userData'), 'netease-state');
    fs.mkdirSync(dir, { recursive: true });
    this.stateFile = path.join(dir, 'session.json');
    if (fs.existsSync(this.stateFile)) {
      try {
        this.state = JSON.parse(fs.readFileSync(this.stateFile, 'utf8'));
      } catch {
        this.state = { cookie: '' };
      }
    }
  }

  getSession() {
    return {
      loggedIn: this.state.cookie.includes('MUSIC_U='),
      nickname: this.state.nickname ?? '',
      userId: this.state.userId ?? '',
      avatarUrl: this.state.avatarUrl ?? '',
    };
  }

  setCookie(cookie: string) {
    this.state.cookie = cookie;
    this.persist();
  }

  logout() {
    this.state = { cookie: '' };
    this.persist();
  }

  private persist() {
    fs.writeFileSync(this.stateFile, JSON.stringify(this.state, null, 2), 'utf8');
  }

  private async requestJson(url: string, init?: RequestInit): Promise<any> {
    const headers: Record<string, string> = {
      ...HEADERS_BASE,
      ...(init?.headers as Record<string, string>),
    };
    if (this.state.cookie) {
      headers.Cookie = this.state.cookie;
    }
    const res = await fetch(url, { ...init, headers });
    return res.json();
  }

  async searchTracks(keyword: string, limit = 30): Promise<Track[]> {
    const url = `https://music.163.com/api/cloudsearch/pc?s=${encodeURIComponent(keyword)}&type=1&limit=${limit}&offset=0`;
    const data = await this.requestJson(url, { method: 'POST' });
    const songs = data?.result?.songs ?? [];
    return songs.map((s: any) => ({
      id: String(s.id),
      providerId: 'netease',
      title: s.name ?? '未知曲目',
      artists: (s.ar ?? s.artists ?? []).map((a: any) => ({ id: String(a.id ?? ''), name: a.name ?? '' })),
      album: {
        id: String(s.al?.id ?? s.album?.id ?? ''),
        title: s.al?.name ?? s.album?.name ?? '',
        coverUrl: s.al?.picUrl ?? '',
      },
      durationMs: Number(s.dt ?? s.duration ?? 0),
      coverUrl: s.al?.picUrl ?? '',
      quality: 'hq_320',
      availableQualities: ['standard_128', 'hq_320', 'sq_flac'],
    }));
  }

  async getToplists(): Promise<PlaylistSummary[]> {
    const data = await this.requestJson('https://music.163.com/api/toplist');
    const list = data?.list ?? [];
    return list.slice(0, 20).map((item: any) => ({
      id: String(item.id),
      providerId: 'netease',
      title: item.name ?? '',
      description: item.description ?? item.updateFrequency ?? '',
      coverUrl: item.coverImgUrl ?? '',
      trackCount: Number(item.trackCount ?? 0),
      playCount: Number(item.playCount ?? 0),
      isToplist: true,
    }));
  }

  async getPlaylistDetail(playlistId: string): Promise<PlaylistDetail> {
    const data = await this.requestJson(`https://music.163.com/api/v6/playlist/detail?id=${encodeURIComponent(playlistId)}`);
    const pl = data?.playlist ?? {};
    const tracks: Track[] = (pl.tracks ?? []).map((s: any) => ({
      id: String(s.id),
      providerId: 'netease',
      title: s.name ?? '',
      artists: (s.ar ?? []).map((a: any) => ({ id: String(a.id ?? ''), name: a.name ?? '' })),
      album: { id: String(s.al?.id ?? ''), title: s.al?.name ?? '', coverUrl: s.al?.picUrl ?? '' },
      durationMs: Number(s.dt ?? 0),
      coverUrl: s.al?.picUrl ?? '',
      quality: 'hq_320',
    }));
    return {
      id: String(pl.id ?? playlistId),
      providerId: 'netease',
      title: pl.name ?? '歌单',
      description: pl.description ?? '',
      coverUrl: pl.coverImgUrl ?? '',
      trackCount: tracks.length,
      playCount: Number(pl.playCount ?? 0),
      creatorName: pl.creator?.nickname ?? '',
      tracks,
    };
  }

  async getLyrics(songId: string): Promise<{ lrc: string; tlyric?: string; romalrc?: string; yrc?: string }> {
    const data = await this.requestJson(
      `https://music.163.com/api/song/lyric?id=${encodeURIComponent(songId)}&lv=1&kv=1&tv=-1&rv=-1&yv=1`,
    );
    return {
      lrc: data?.lrc?.lyric ?? '',
      tlyric: data?.tlyric?.lyric ?? '',
      romalrc: data?.romalrc?.lyric ?? '',
      yrc: data?.yrc?.lyric ?? '',
    };
  }

  async getComments(songId: string, limit = 25): Promise<{ hot: CommentItem[]; latest: CommentItem[] }> {
    const data = await this.requestJson(
      `https://music.163.com/api/v1/resource/comments/R_SO_4_${encodeURIComponent(songId)}?limit=${limit}&offset=0`,
    );
    const mapComment = (c: any): CommentItem => ({
      id: String(c.commentId ?? ''),
      userNickname: c.user?.nickname ?? '音乐听众',
      userAvatarUrl: c.user?.avatarUrl ?? '',
      content: c.content ?? '',
      timeMs: Number(c.time ?? Date.now()),
      likedCount: Number(c.likedCount ?? 0),
      liked: Boolean(c.liked),
      replyCount: Array.isArray(c.beReplied) ? c.beReplied.length : 0,
    });
    return {
      hot: (data?.hotComments ?? []).map(mapComment),
      latest: (data?.comments ?? []).map(mapComment),
    };
  }

  async resolvePlayUrl(songId: string): Promise<string> {
    const data = await this.requestJson(
      `https://music.163.com/api/song/enhance/player/url?ids=[${encodeURIComponent(songId)}]&br=320000`,
    );
    const url = data?.data?.[0]?.url;
    if (url) return url;
    return `https://music.163.com/song/media/outer/url?id=${encodeURIComponent(songId)}.mp3`;
  }
}
