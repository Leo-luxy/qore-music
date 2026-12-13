import React, { useState } from 'react';
import { Track } from '@core/types/media';
import { SEED_TRACKS } from '@renderer/data/seedCatalog';
import { GlasmioGroupedList, GlasmioListRow } from '@renderer/components/glasmio/GlasmioGroupedList';
import { SfIcon } from '@renderer/components/glasmio/SfIcons';

export interface SearchPageProps {
  activeSource: string;
  onChangeSource: (providerId: string) => void;
  onPlayTrack: (track: Track, list?: Track[]) => void;
  onPlayNext: (track: Track) => void;
}

const HOT_KEYWORDS = ['周杰伦', '林俊杰', '邓紫棋', '方大同', 'City Pop', '陈奕迅', '王菲', '陶喆'];

export const SearchPage: React.FC<SearchPageProps> = ({
  activeSource,
  onChangeSource,
  onPlayTrack,
  onPlayNext,
}) => {
  const [query, setQuery] = useState('');
  const [history, setHistory] = useState<string[]>(['晴天', '修炼爱情', '方大同']);
  const [results, setResults] = useState<Track[]>([]);
  const [searching, setSearching] = useState(false);
  const [resultTab, setResultTab] = useState<'track' | 'album' | 'artist' | 'playlist'>('track');

  const executeSearch = async (keyword: string) => {
    const q = keyword.trim();
    if (!q) return;
    setQuery(q);
    setHistory((prev) => [q, ...prev.filter((item) => item !== q)].slice(0, 10));
    setSearching(true);

    try {
      if (activeSource === 'netease' && window.qoreDesktop?.neteaseSearch) {
        const list = await window.qoreDesktop.neteaseSearch(q);
        if (Array.isArray(list) && list.length > 0) {
          setResults(list);
          setSearching(false);
          return;
        }
      } else if (activeSource === 'qqmusic' && window.qoreDesktop?.invokeSource) {
        const res: any = await window.qoreDesktop.invokeSource('qqmusic', 'catalog.search', {
          query: q,
          type: resultTab,
          page: 1,
          limit: 30,
        });
        const items = res?.items ?? res?.tracks ?? [];
        if (Array.isArray(items) && items.length > 0) {
          const mapped: Track[] = items
            .map((entry: any) => entry.track ?? entry)
            .filter((t: any) => t?.title)
            .map((t: any) => ({
              id: String(t.trackId ?? t.id),
              providerId: 'qqmusic',
              title: t.title,
              artists: (t.artists ?? []).map((a: any) => ({ id: String(a.artistId ?? ''), name: a.name ?? '' })),
              album: { id: String(t.album?.albumId ?? ''), title: t.album?.title ?? '' },
              durationMs: Number(t.durationMs ?? 0),
              coverUrl: t.artworkUrl ?? '',
              quality: 'sq_flac',
            }));
          if (mapped.length > 0) {
            setResults(mapped);
            setSearching(false);
            return;
          }
        }
      }
    } catch {
      // Fall back to local fuzzy filter on seed tracks if offline
    }

    const lower = q.toLowerCase();
    const fallback = SEED_TRACKS.filter(
      (t) =>
        t.title.toLowerCase().includes(lower) ||
        t.artists.some((a) => a.name.toLowerCase().includes(lower)) ||
        t.album.title.toLowerCase().includes(lower),
    );
    setResults(fallback.length > 0 ? fallback : SEED_TRACKS);
    setSearching(false);
  };

  return (
    <div style={{ padding: '4px 24px 168px' }}>
      <h1 style={{ margin: '0 0 16px', fontSize: '34px', fontWeight: 800 }}>搜索</h1>

      {/* Search Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          executeSearch(query);
        }}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          background: 'var(--bg-surface)',
          border: '1px solid var(--divider)',
          borderRadius: '14px',
          padding: '10px 14px',
          marginBottom: '16px',
        }}
      >
        <SfIcon name="search" size={18} color="var(--text-secondary)" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="搜索歌曲、歌手、专辑、歌单…"
          style={{
            flex: 1,
            border: 'none',
            outline: 'none',
            background: 'transparent',
            color: 'var(--text-primary)',
            fontSize: '15px',
          }}
        />
        <button
          type="submit"
          style={{
            padding: '6px 14px',
            borderRadius: '999px',
            background: 'var(--accent)',
            color: '#FFFFFF',
            fontSize: '13px',
            fontWeight: 600,
          }}
        >
          搜索
        </button>
      </form>

      {/* Source & Type Switcher */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', marginBottom: '20px' }}>
        <div style={{ display: 'flex', gap: '8px' }}>
          {[
            { id: 'qqmusic', label: 'QQ 音乐' },
            { id: 'netease', label: '网易云音乐' },
          ].map((src) => (
            <button
              key={src.id}
              onClick={() => onChangeSource(src.id)}
              style={{
                padding: '5px 12px',
                borderRadius: '999px',
                fontSize: '12.5px',
                fontWeight: 600,
                background: activeSource === src.id ? 'var(--accent-soft)' : 'var(--bg-surface)',
                color: activeSource === src.id ? 'var(--accent)' : 'var(--text-secondary)',
                border: `1px solid ${activeSource === src.id ? 'var(--accent)' : 'var(--divider)'}`,
              }}
            >
              {src.label}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', gap: '6px' }}>
          {(
            [
              ['track', '单曲'],
              ['album', '专辑'],
              ['artist', '歌手'],
              ['playlist', '歌单'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setResultTab(id)}
              style={{
                padding: '5px 11px',
                borderRadius: '999px',
                fontSize: '12.5px',
                fontWeight: 600,
                background: resultTab === id ? 'var(--bg-surface-subtle)' : 'transparent',
                color: resultTab === id ? 'var(--text-primary)' : 'var(--text-secondary)',
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Hot & History */}
      {results.length === 0 && (
        <>
          <div style={{ marginBottom: '20px' }}>
            <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '10px' }}>
              搜索历史
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {history.map((item) => (
                <button
                  key={item}
                  onClick={() => executeSearch(item)}
                  style={{
                    padding: '6px 13px',
                    borderRadius: '999px',
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--divider)',
                    fontSize: '13px',
                  }}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '10px' }}>
              热门推荐
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {HOT_KEYWORDS.map((kw) => (
                <button
                  key={kw}
                  onClick={() => executeSearch(kw)}
                  style={{
                    padding: '6px 13px',
                    borderRadius: '999px',
                    background: 'var(--accent-soft)',
                    color: 'var(--accent)',
                    fontSize: '13px',
                    fontWeight: 600,
                  }}
                >
                  {kw}
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Results */}
      {searching && <div style={{ color: 'var(--text-secondary)', padding: '20px 0' }}>正在搜索…</div>}

      {!searching && results.length > 0 && (
        <GlasmioGroupedList header={`搜索结果 (${results.length})`}>
          {results.map((track, idx) => (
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
                    padding: '5px 10px',
                    borderRadius: '999px',
                    background: 'var(--bg-surface-subtle)',
                    fontSize: '12px',
                    fontWeight: 600,
                  }}
                >
                  下一首播放
                </button>
              }
              isLast={idx === results.length - 1}
              onClick={() => onPlayTrack(track, results)}
            />
          ))}
        </GlasmioGroupedList>
      )}
    </div>
  );
};
