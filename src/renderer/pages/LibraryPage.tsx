import React, { useState } from 'react';
import { DownloadTask, HistoryEntry, PlaylistSummary, Track } from '@core/types/media';
import { GlasmioGroupedList, GlasmioListRow } from '@renderer/components/glasmio/GlasmioGroupedList';
import { SfIcon } from '@renderer/components/glasmio/SfIcons';

export type LibrarySubPage =
  | 'root'
  | 'liked'
  | 'playlists'
  | 'albums'
  | 'artists'
  | 'podcasts'
  | 'downloads'
  | 'cloud'
  | 'history'
  | 'local';

export interface LibraryPageProps {
  likedTracks: Track[];
  playlists: PlaylistSummary[];
  history: HistoryEntry[];
  downloads: DownloadTask[];
  localFolders: string[];
  localTracks: Track[];
  onAddLocalFolder: () => void;
  onRescanLocal: () => void;
  onPlayTrack: (track: Track, list?: Track[]) => void;
  onOpenPlaylist: (pl: PlaylistSummary) => void;
  onOpenSpecialRoute: (route: 'account' | 'recognition' | 'listen_together') => void;
}

export const LibraryPage: React.FC<LibraryPageProps> = ({
  likedTracks,
  playlists,
  history,
  downloads,
  localFolders,
  localTracks,
  onAddLocalFolder,
  onRescanLocal,
  onPlayTrack,
  onOpenPlaylist,
  onOpenSpecialRoute,
}) => {
  const [subPage, setSubPage] = useState<LibrarySubPage>('root');

  if (subPage !== 'root') {
    const titleMap: Record<Exclude<LibrarySubPage, 'root'>, string> = {
      liked: '我喜欢的歌曲',
      playlists: '自建与收藏歌单',
      albums: '收藏专辑',
      artists: '关注歌手',
      podcasts: '播客与电台',
      downloads: '已下载管理',
      cloud: '网易云盘音乐',
      history: '播放历史',
      local: '本地音乐库',
    };

    const tracksToShow =
      subPage === 'liked'
        ? likedTracks
        : subPage === 'history'
          ? history.map((h) => h.track)
          : subPage === 'local'
            ? localTracks
            : subPage === 'downloads'
              ? downloads.filter((d) => d.status === 'completed').map((d) => d.track)
              : [];

    return (
      <div style={{ padding: '4px 24px 168px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '18px' }}>
          <button
            onClick={() => setSubPage('root')}
            style={{
              padding: '6px 12px',
              borderRadius: '999px',
              background: 'var(--bg-surface)',
              border: '1px solid var(--divider)',
              fontSize: '13px',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
            }}
          >
            <SfIcon name="chevronBack" size={14} /> 媒体库
          </button>
          <h1 style={{ margin: 0, fontSize: '28px', fontWeight: 800 }}>{titleMap[subPage]}</h1>
        </div>

        {subPage === 'local' && (
          <GlasmioGroupedList header="本地扫描目录（支持 MP3 / FLAC / M4A / WAV / OGG / AAC / OPUS）">
            <GlasmioListRow
              icon="folder"
              iconBg="#34C759"
              title="添加本地音乐目录"
              subtitle={localFolders.length > 0 ? localFolders.join(' · ') : '尚未添加目录'}
              trailing={
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    onClick={onAddLocalFolder}
                    style={{
                      padding: '6px 12px',
                      borderRadius: '999px',
                      background: 'var(--accent)',
                      color: '#FFFFFF',
                      fontSize: '12.5px',
                      fontWeight: 600,
                    }}
                  >
                    选择目录
                  </button>
                  {localFolders.length > 0 && (
                    <button
                      onClick={onRescanLocal}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '999px',
                        background: 'var(--bg-surface-subtle)',
                        fontSize: '12.5px',
                        fontWeight: 600,
                      }}
                    >
                      重新扫描
                    </button>
                  )}
                </div>
              }
              isLast
            />
          </GlasmioGroupedList>
        )}

        {tracksToShow.length > 0 ? (
          <GlasmioGroupedList header={`共 ${tracksToShow.length} 首曲目`}>
            {tracksToShow.map((track, idx) => (
              <GlasmioListRow
                key={`${track.id}-${idx}`}
                icon="musicNote"
                iconBg="linear-gradient(135deg, #FF3B30, #FF9F0A)"
                title={track.title}
                subtitle={`${track.artists.map((a) => a.name).join(' / ')} · ${track.album.title}`}
                value={track.localPath ? '本地' : track.providerId.toUpperCase()}
                isLast={idx === tracksToShow.length - 1}
                onClick={() => onPlayTrack(track, tracksToShow)}
              />
            ))}
          </GlasmioGroupedList>
        ) : (
          <GlasmioGroupedList>
            <GlasmioListRow
              icon="info"
              iconBg="#8E8E93"
              title="暂无内容"
              subtitle="播放、收藏或扫描本地音乐后将自动显示在这里"
              isLast
            />
          </GlasmioGroupedList>
        )}
      </div>
    );
  }

  return (
    <div style={{ padding: '4px 24px 168px' }}>
      <h1 style={{ margin: '0 0 18px', fontSize: '34px', fontWeight: 800 }}>媒体库</h1>

      <GlasmioGroupedList header="我的曲库">
        <GlasmioListRow icon="heart" iconBg="#FF2D55" title="我喜欢的歌曲" value={`${likedTracks.length} 首`} showChevron onClick={() => setSubPage('liked')} />
        <GlasmioListRow icon="library" iconBg="#FF3B30" title="歌单" value={`${playlists.length} 个`} showChevron onClick={() => setSubPage('playlists')} />
        <GlasmioListRow icon="sparkles" iconBg="#5856D6" title="专辑与歌手" value="全部收藏" showChevron onClick={() => setSubPage('albums')} />
        <GlasmioListRow icon="musicNote" iconBg="#AF52DE" title="播客与电台" value="Podcast" showChevron onClick={() => setSubPage('podcasts')} />
        <GlasmioListRow icon="download" iconBg="#007AFF" title="已下载" value={`${downloads.length} 项`} showChevron onClick={() => setSubPage('downloads')} />
        <GlasmioListRow icon="cloud" iconBg="#32ADE6" title="云盘音乐" value="网易云盘" showChevron onClick={() => setSubPage('cloud')} />
        <GlasmioListRow icon="folder" iconBg="#34C759" title="本地音乐" value={`${localTracks.length} 首`} showChevron onClick={() => setSubPage('local')} />
        <GlasmioListRow icon="clock" iconBg="#FF9500" title="播放历史" value={`${history.length} 条`} showChevron isLast onClick={() => setSubPage('history')} />
      </GlasmioGroupedList>

      <GlasmioGroupedList header="账号与扩展功能">
        <GlasmioListRow icon="person" iconBg="#0A84FF" title="账号主页与听歌统计" subtitle="QQ 音乐 / 网易云账号状态、听歌排行与私信" showChevron onClick={() => onOpenSpecialRoute('account')} />
        <GlasmioListRow icon="sparkles" iconBg="#FF9500" title="听歌识曲" subtitle="环境音频识别入口" showChevron onClick={() => onOpenSpecialRoute('recognition')} />
        <GlasmioListRow icon="heart" iconBg="#FF375F" title="一起听" subtitle="创建或加入好友同步听歌房间" showChevron isLast onClick={() => onOpenSpecialRoute('listen_together')} />
      </GlasmioGroupedList>

      <h2 style={{ margin: '24px 0 12px', fontSize: '20px', fontWeight: 700 }}>最近收藏歌单</h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))', gap: '16px' }}>
        {playlists.slice(0, 6).map((pl) => (
          <div key={pl.id} onClick={() => onOpenPlaylist(pl)} style={{ cursor: 'pointer' }}>
            <div
              style={{
                width: '100%',
                aspectRatio: '1 / 1',
                borderRadius: '12px',
                background: 'linear-gradient(135deg, #FF3B30, #5E5CE6)',
                marginBottom: '8px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <SfIcon name="library" size={34} color="rgba(255,255,255,0.86)" />
            </div>
            <div style={{ fontSize: '14px', fontWeight: 600 }}>{pl.title}</div>
            <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>{pl.trackCount ?? 0} 首</div>
          </div>
        ))}
      </div>
    </div>
  );
};
