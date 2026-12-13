import React, { useEffect, useMemo, useState } from 'react';
import { AudioQuality, CommentItem, PlaylistSummary, Track } from '@core/types/media';
import { SEED_TRACKS } from '@renderer/data/seedCatalog';
import { GlasmioGroupedList, GlasmioListRow } from '@renderer/components/glasmio/GlasmioGroupedList';
import { SfIcon } from '@renderer/components/glasmio/SfIcons';

export type DetailViewState =
  | { kind: 'playlist'; playlist: PlaylistSummary }
  | { kind: 'comments'; track: Track; comments: CommentItem[] }
  | { kind: 'account' }
  | { kind: 'recognition' }
  | { kind: 'listen_together' }
  | null;

export interface DetailOverlayProps {
  detail: DetailViewState;
  onClose: () => void;
  onPlayTrack: (track: Track, list?: Track[]) => void;
  onPlayNext: (track: Track) => void;
  onOpenWebLogin: (provider: 'qqmusic' | 'netease') => void;
}

export const DetailOverlay: React.FC<DetailOverlayProps> = ({
  detail,
  onClose,
  onPlayTrack,
  onPlayNext,
  onOpenWebLogin,
}) => {
  const [filterText, setFilterText] = useState('');
  const [roomCode, setRoomCode] = useState('QORE-8842');
  const [recognizing, setRecognizing] = useState(false);
  const [playlistTracks, setPlaylistTracks] = useState<Track[]>(SEED_TRACKS);
  const [liveComments, setLiveComments] = useState<CommentItem[]>([]);
  const [loading, setLoading] = useState(false);

  // Fetch real live playlist tracks or song comments from .meisource / NetEase
  useEffect(() => {
    let alive = true;
    setFilterText('');
    if (!detail) return;

    if (detail.kind === 'playlist') {
      setPlaylistTracks(SEED_TRACKS);
      setLoading(true);
      const loadPl = async () => {
        try {
          if (detail.playlist.providerId === 'netease' && window.qoreDesktop?.neteasePlaylist) {
            const res = await window.qoreDesktop.neteasePlaylist(detail.playlist.id);
            if (alive && Array.isArray(res?.tracks) && res.tracks.length > 0) {
              setPlaylistTracks(res.tracks);
              setLoading(false);
              return;
            }
          } else if (detail.playlist.providerId === 'qqmusic' && window.qoreDesktop?.invokeSource) {
            const res: any = await window.qoreDesktop.invokeSource('qqmusic', 'playlist.tracks', {
              playlistId: detail.playlist.id,
              page: 1,
              limit: 60,
            });
            const items = res?.items ?? res?.tracks ?? [];
            if (alive && Array.isArray(items) && items.length > 0) {
              const mapped: Track[] = items
                .map((e: any) => e.track ?? e)
                .filter((t: any) => t?.title)
                .map((t: any) => ({
                  id: String(t.trackId ?? t.id),
                  providerId: 'qqmusic',
                  title: t.title,
                  artists: (t.artists ?? []).map((a: any) => ({ id: String(a.artistId ?? ''), name: a.name ?? '' })),
                  album: { id: String(t.album?.albumId ?? ''), title: t.album?.title ?? '' },
                  durationMs: Number(t.durationMs ?? 0),
                  coverUrl: t.artworkUrl ?? '',
                  quality: 'sq_flac' as AudioQuality,
                }));
              if (mapped.length > 0) {
                setPlaylistTracks(mapped);
                setLoading(false);
                return;
              }
            }
          }
        } catch {}
        if (alive) setLoading(false);
      };
      loadPl();
    } else if (detail.kind === 'comments') {
      setLiveComments(detail.comments);
      setLoading(true);
      const loadComments = async () => {
        try {
          if (detail.track.providerId === 'netease' && window.qoreDesktop?.neteaseComments) {
            const res = await window.qoreDesktop.neteaseComments(detail.track.id);
            const combined = [...(res?.hot ?? []), ...(res?.latest ?? [])];
            if (alive && combined.length > 0) {
              setLiveComments(combined);
              setLoading(false);
              return;
            }
          } else if (detail.track.providerId === 'qqmusic' && window.qoreDesktop?.invokeSource) {
            const res: any = await window.qoreDesktop.invokeSource('qqmusic', 'feature.invoke', {
              feature: 'social',
              action: 'comments',
              parameters: { contentType: 'track', contentId: detail.track.id, sortType: 'hot', pageNo: 1, pageSize: 25 },
            });
            if (alive && Array.isArray(res?.comments) && res.comments.length > 0) {
              setLiveComments(
                res.comments.map((c: any) => ({
                  id: String(c.commentId),
                  userNickname: c.user?.nickname ?? '音乐听众',
                  userAvatarUrl: c.user?.avatarUrl ?? '',
                  content: c.content ?? '',
                  timeMs: Number(c.time ?? Date.now()),
                  likedCount: Number(c.likedCount ?? 0),
                  liked: Boolean(c.liked),
                  replyCount: Number(c.replyCount ?? 0),
                })),
              );
              setLoading(false);
              return;
            }
          }
        } catch {}
        if (alive) setLoading(false);
      };
      loadComments();
    }

    return () => {
      alive = false;
    };
  }, [detail]);

  const filteredTracks = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return playlistTracks;
    return playlistTracks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artists.some((a) => a.name.toLowerCase().includes(q)),
    );
  }, [filterText, playlistTracks]);

  if (!detail) return null;

  return (
    <div style={{ padding: '4px 24px 168px' }}>
      <div style={{ marginBottom: '16px' }}>
        <button
          onClick={onClose}
          style={{
            padding: '7px 14px',
            borderRadius: '999px',
            background: 'var(--bg-surface)',
            border: '1px solid var(--divider)',
            fontSize: '13px',
            fontWeight: 600,
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
          }}
        >
          <SfIcon name="chevronBack" size={14} /> 返回
        </button>
      </div>

      {detail.kind === 'playlist' && (
        <>
          <div style={{ display: 'flex', gap: '22px', alignItems: 'flex-end', marginBottom: '24px', flexWrap: 'wrap' }}>
            <div
              style={{
                width: '180px',
                height: '180px',
                borderRadius: '18px',
                background: detail.playlist.coverUrl
                  ? `url("${detail.playlist.coverUrl}") center/cover no-repeat`
                  : 'linear-gradient(135deg, #FF3B30, #5E5CE6)',
                boxShadow: '0 14px 30px rgba(0,0,0,0.18)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {!detail.playlist.coverUrl && <SfIcon name="library" size={56} color="rgba(255,255,255,0.88)" />}
            </div>
            <div style={{ flex: 1, minWidth: '240px' }}>
              <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--accent)', marginBottom: '6px' }}>
                {detail.playlist.isToplist ? '官方排行榜' : '精选歌单'} · {detail.playlist.providerId.toUpperCase()}
              </div>
              <h1 style={{ margin: '0 0 8px', fontSize: '30px', fontWeight: 800 }}>{detail.playlist.title}</h1>
              <div style={{ fontSize: '13.5px', color: 'var(--text-secondary)', marginBottom: '14px' }}>
                {detail.playlist.description || 'Qore Music 精选曲目'}
              </div>
              <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                <button
                  onClick={() => onPlayTrack(filteredTracks[0] ?? SEED_TRACKS[0], filteredTracks)}
                  style={{
                    padding: '9px 22px',
                    borderRadius: '999px',
                    background: 'var(--accent)',
                    color: '#FFFFFF',
                    fontSize: '14px',
                    fontWeight: 700,
                  }}
                >
                  ▶ 播放全部
                </button>
                <input
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  placeholder="列表内搜索定位…"
                  style={{
                    padding: '8px 14px',
                    borderRadius: '999px',
                    border: '1px solid var(--divider)',
                    background: 'var(--bg-surface)',
                    color: 'var(--text-primary)',
                    fontSize: '13px',
                    outline: 'none',
                  }}
                />
                {loading && <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>加载实时曲目中…</span>}
              </div>
            </div>
          </div>

          <GlasmioGroupedList header={`曲目列表 (${filteredTracks.length})`}>
            {filteredTracks.map((track, idx) => (
              <GlasmioListRow
                key={`${track.id}-${idx}`}
                icon="musicNote"
                iconBg="linear-gradient(135deg, #FF3B30, #FF9F0A)"
                title={track.title}
                subtitle={`${track.artists.map((a) => a.name).join(' / ')} · ${track.album.title}`}
                trailing={
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onPlayNext(track);
                    }}
                    style={{
                      padding: '4px 10px',
                      borderRadius: '999px',
                      background: 'var(--bg-surface-subtle)',
                      fontSize: '12px',
                    }}
                  >
                    插播
                  </button>
                }
                isLast={idx === filteredTracks.length - 1}
                onClick={() => onPlayTrack(track, filteredTracks)}
              />
            ))}
          </GlasmioGroupedList>
        </>
      )}

      {detail.kind === 'comments' && (
        <>
          <h1 style={{ margin: '0 0 6px', fontSize: '28px', fontWeight: 800 }}>歌曲评论与百科</h1>
          <div style={{ fontSize: '14px', color: 'var(--text-secondary)', marginBottom: '20px' }}>
            {detail.track.title} — {detail.track.artists.map((a) => a.name).join(' / ')}
          </div>
          <GlasmioGroupedList header="歌曲百科（SongWiki）">
            <GlasmioListRow icon="info" iconBg="#5856D6" title="专辑" value={detail.track.album.title} />
            <GlasmioListRow icon="sparkles" iconBg="#FF9500" title="音源与音质" value={`${detail.track.providerId.toUpperCase()} · ${detail.track.quality ?? 'SQ'}`} isLast />
          </GlasmioGroupedList>
          <GlasmioGroupedList header={`精彩热评 (${liveComments.length})${loading ? ' · 加载中…' : ''}`}>
            {liveComments.map((c, idx) => (
              <GlasmioListRow
                key={c.id}
                icon="person"
                iconBg="#0A84FF"
                title={c.userNickname}
                subtitle={c.content}
                value={`♥ ${c.likedCount}`}
                isLast={idx === liveComments.length - 1}
              />
            ))}
          </GlasmioGroupedList>
        </>
      )}

      {detail.kind === 'account' && (
        <>
          <h1 style={{ margin: '0 0 18px', fontSize: '30px', fontWeight: 800 }}>账号中心与听歌统计</h1>
          <GlasmioGroupedList header="一键桌面网页登录（自动提取 Session / MUSIC_U）">
            <GlasmioListRow
              icon="person"
              iconBg="#34C759"
              title="QQ 音乐桌面网页登录"
              subtitle="支持 QQ / 微信扫码登录，自动同步 Cookie 与个人歌单"
              showChevron
              onClick={() => onOpenWebLogin('qqmusic')}
            />
            <GlasmioListRow
              icon="person"
              iconBg="#FF3B30"
              title="网易云音乐桌面网页登录"
              subtitle="支持 QQ / 微信 / 手机号 / 二维码登录，自动提取 MUSIC_U"
              showChevron
              isLast
              onClick={() => onOpenWebLogin('netease')}
            />
          </GlasmioGroupedList>
          <GlasmioGroupedList header="听歌统计与社交">
            <GlasmioListRow icon="clock" iconBg="#5856D6" title="本周听歌时长" value="12 小时 40 分钟" />
            <GlasmioListRow icon="heart" iconBg="#FF2D55" title="私信与好友动态" subtitle="对齐 Android social 会话协议" isLast />
          </GlasmioGroupedList>
        </>
      )}

      {detail.kind === 'recognition' && (
        <div style={{ maxWidth: '520px' }}>
          <h1 style={{ margin: '0 0 16px', fontSize: '30px', fontWeight: 800 }}>听歌识曲</h1>
          <GlasmioGroupedList>
            <GlasmioListRow
              icon="sparkles"
              iconBg="#FF3B30"
              title={recognizing ? '正在聆听环境音频…' : '点击开始识别周围正在播放的歌曲'}
              subtitle="支持麦克风与系统音频指纹识别入口"
              trailing={
                <button
                  onClick={() => setRecognizing((r) => !r)}
                  style={{
                    padding: '7px 16px',
                    borderRadius: '999px',
                    background: 'var(--accent)',
                    color: '#FFFFFF',
                    fontSize: '13px',
                    fontWeight: 700,
                  }}
                >
                  {recognizing ? '停止' : '开始识曲'}
                </button>
              }
              isLast
            />
          </GlasmioGroupedList>
        </div>
      )}

      {detail.kind === 'listen_together' && (
        <div style={{ maxWidth: '520px' }}>
          <h1 style={{ margin: '0 0 16px', fontSize: '30px', fontWeight: 800 }}>一起听</h1>
          <GlasmioGroupedList header="房间同步">
            <GlasmioListRow
              icon="heart"
              iconBg="#FF2D55"
              title="当前房间邀请码"
              subtitle="将邀请码发给好友即可实时同步歌单与进度"
              value={roomCode}
              trailing={
                <button
                  onClick={() => setRoomCode(`QORE-${Math.floor(1000 + Math.random() * 9000)}`)}
                  style={{
                    padding: '6px 12px',
                    borderRadius: '999px',
                    background: 'var(--bg-surface-subtle)',
                    fontSize: '12.5px',
                    fontWeight: 600,
                  }}
                >
                  刷新房间
                </button>
              }
              isLast
            />
          </GlasmioGroupedList>
        </div>
      )}
    </div>
  );
};
