import React, { useEffect, useState } from 'react';
import { PlaylistSummary, SourcePluginInfo } from '@core/types/media';
import { SEED_PLAYLISTS } from '@renderer/data/seedCatalog';
import { SfIcon } from '@renderer/components/glasmio/SfIcons';

export interface ExplorePageProps {
  sources: SourcePluginInfo[];
  activeSource: string;
  onChangeSource: (providerId: string) => void;
  onOpenPlaylist: (playlist: PlaylistSummary) => void;
}

const CATEGORIES = ['官方歌单', '排行榜', '华语', '欧美', '日韩', '电子', '轻音乐', 'ACG', '民谣', '说唱'];
const GRADIENTS = [
  'linear-gradient(135deg, #FF3B30, #FF9F0A)',
  'linear-gradient(135deg, #5E5CE6, #32ADE6)',
  'linear-gradient(135deg, #34C759, #0A84FF)',
  'linear-gradient(135deg, #BF5AF2, #FF2D55)',
  'linear-gradient(135deg, #FF9500, #FF375F)',
  'linear-gradient(135deg, #00C7BE, #5856D6)',
];

export const ExplorePage: React.FC<ExplorePageProps> = ({
  sources,
  activeSource,
  onChangeSource,
  onOpenPlaylist,
}) => {
  const [selectedCategory, setSelectedCategory] = useState('官方歌单');
  const [charts, setCharts] = useState<PlaylistSummary[]>(SEED_PLAYLISTS);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      setLoading(true);
      try {
        if (activeSource === 'netease' && window.qoreDesktop?.neteaseToplists) {
          const list = await window.qoreDesktop.neteaseToplists();
          if (alive && Array.isArray(list) && list.length > 0) {
            setCharts(list);
            setLoading(false);
            return;
          }
        } else if (activeSource === 'qqmusic' && window.qoreDesktop?.invokeSource) {
          const res: any = await window.qoreDesktop.invokeSource('qqmusic', 'feature.invoke', {
            feature: 'discovery',
            action: 'topLists',
            parameters: {},
          });
          if (alive && Array.isArray(res?.list) && res.list.length > 0) {
            setCharts(
              res.list.slice(0, 12).map((item: any) => ({
                id: String(item.id),
                providerId: 'qqmusic',
                title: item.name,
                description: item.description ?? 'QQ 音乐官方榜单',
                coverUrl: item.coverImgUrl ?? '',
                isToplist: true,
              })),
            );
            setLoading(false);
            return;
          }
        }
      } catch {
        // Fallback smoothly to seed charts if offline
      }
      if (alive) {
        setCharts(SEED_PLAYLISTS);
        setLoading(false);
      }
    };
    load();
    return () => {
      alive = false;
    };
  }, [activeSource]);

  const sourceOptions = [
    ...sources.filter((s) => s.enabled).map((s) => ({ id: s.providerId, name: s.name })),
    { id: 'netease', name: '网易云音乐' },
  ];

  return (
    <div style={{ padding: '4px 24px 168px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
        <h1 style={{ margin: 0, fontSize: '34px', fontWeight: 800 }}>发现</h1>
        <div style={{ display: 'flex', gap: '8px' }}>
          {sourceOptions.map((src) => {
            const active = src.id === activeSource;
            return (
              <button
                key={src.id}
                onClick={() => onChangeSource(src.id)}
                style={{
                  padding: '6px 14px',
                  borderRadius: '999px',
                  fontSize: '13px',
                  fontWeight: 600,
                  background: active ? 'var(--accent)' : 'var(--bg-surface)',
                  color: active ? '#FFFFFF' : 'var(--text-primary)',
                  border: '1px solid var(--divider)',
                }}
              >
                {src.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Category Chips */}
      <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '10px', marginBottom: '22px' }}>
        {CATEGORIES.map((cat) => {
          const active = cat === selectedCategory;
          return (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              style={{
                padding: '7px 15px',
                borderRadius: '999px',
                fontSize: '13px',
                fontWeight: 600,
                flexShrink: 0,
                background: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                color: active ? 'var(--accent)' : 'var(--text-secondary)',
                border: `1px solid ${active ? 'var(--accent)' : 'var(--divider)'}`,
              }}
            >
              {cat}
            </button>
          );
        })}
      </div>

      {/* Charts & Featured Playlists Grid */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
        <h2 style={{ margin: 0, fontSize: '21px', fontWeight: 700 }}>
          {selectedCategory} · {activeSource === 'netease' ? '网易云音乐' : 'QQ 音乐'}
        </h2>
        {loading && <span style={{ fontSize: '12.5px', color: 'var(--text-secondary)' }}>同步榜单中…</span>}
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(185px, 1fr))',
          gap: '18px',
        }}
      >
        {charts.map((pl, idx) => (
          <div
            key={`${pl.providerId}-${pl.id}`}
            onClick={() => onOpenPlaylist(pl)}
            style={{ cursor: 'pointer' }}
          >
            <div
              style={{
                width: '100%',
                aspectRatio: '1 / 1',
                borderRadius: '14px',
                background: pl.coverUrl
                  ? `url("${pl.coverUrl}") center/cover no-repeat`
                  : GRADIENTS[idx % GRADIENTS.length],
                boxShadow: '0 8px 22px rgba(0,0,0,0.14)',
                marginBottom: '9px',
                position: 'relative',
                overflow: 'hidden',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {!pl.coverUrl && <SfIcon name="safari" size={38} color="rgba(255,255,255,0.85)" />}
              {pl.isToplist && (
                <span
                  style={{
                    position: 'absolute',
                    left: '10px',
                    top: '10px',
                    fontSize: '10px',
                    fontWeight: 700,
                    color: '#FFFFFF',
                    background: 'rgba(0,0,0,0.34)',
                    backdropFilter: 'blur(8px)',
                    padding: '3px 8px',
                    borderRadius: '999px',
                  }}
                >
                  官方榜
                </span>
              )}
            </div>
            <div style={{ fontSize: '14.5px', fontWeight: 600, lineHeight: 1.3 }}>{pl.title}</div>
            <div
              style={{
                fontSize: '12px',
                color: 'var(--text-secondary)',
                marginTop: '3px',
                display: '-webkit-box',
                WebkitLineClamp: 2,
                WebkitBoxOrient: 'vertical',
                overflow: 'hidden',
              }}
            >
              {pl.description || pl.creatorName || '精选歌单'}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
