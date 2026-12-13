import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ShellTabId } from '@core/types/navigation';
import {
  AudioQuality,
  CommentItem,
  DownloadTask,
  PlaylistSummary,
  SourcePluginInfo,
  Track,
} from '@core/types/media';
import { DynamicFrameRateMode } from '@core/types/theme';
import {
  buildShuffleOrder,
  createInitialQueueState,
  getNextIndex,
  getPreviousIndex,
  insertPlayNext,
  QueueState,
  recordHistory,
  removeQueueTrack,
} from '@core/playback/queue';
import { evaluateLyricTimeline, parseLyricsAuto } from '@core/lyrics/parser';
import { EqualizerConfig, QoreAudioEngine } from '@renderer/audio/AudioEngine';
import { CollapsibleHeader } from '@renderer/components/glasmio/CollapsibleHeader';
import { FloatingMiniPlayer } from '@renderer/components/glasmio/FloatingMiniPlayer';
import { GlasmioAlertDialog } from '@renderer/components/glasmio/GlasmioAlertDialog';
import { GlasmioTabBar } from '@renderer/components/glasmio/GlasmioTabBar';
import {
  AppleMusicTabletPlayer,
  TabletDetailMode,
} from '@renderer/components/player/AppleMusicTabletPlayer';
import { DEMO_KARAOKE_TTML, SEED_PLAYLISTS, SEED_TRACKS } from '@renderer/data/seedCatalog';
import { ExplorePage } from '@renderer/pages/ExplorePage';
import { LibraryPage } from '@renderer/pages/LibraryPage';
import { SearchPage } from '@renderer/pages/SearchPage';
import { DetailOverlay, DetailViewState } from '@renderer/pages/DetailOverlay';
import { SettingsPage, SettingsSection } from '@renderer/pages/SettingsPage';
import { TitleBar } from './TitleBar';
import { HomeView } from './HomeView';

declare global {
  interface Window {
    qoreDesktop?: any;
    __qoreDebug?: {
      setTheme: (theme: 'light' | 'dark') => void;
      setTab: (tab: ShellTabId) => void;
      setForcedLens: (state: { index: number; velocityX?: number } | null) => void;
      setScrollTop: (y: number) => void;
      setDialogOpen: (open: boolean) => void;
      setPlayerOpen: (open: boolean, detail?: TabletDetailMode) => void;
      setLyricDemoTime: (ms: number) => void;
      setSettingsSection: (sec: SettingsSection) => void;
    };
  }
}

const TAB_TITLES: Record<ShellTabId, string> = {
  home: '首页',
  find_music: '发现',
  library: '媒体库',
  setting: '设置',
  search: '搜索',
};

const DEMO_COMMENTS: CommentItem[] = [
  {
    id: 'c1',
    userNickname: '晴天小黄花',
    userAvatarUrl: '',
    content: '前奏响起的那一秒，整个青春都回来了。Qore Music 桌面版的逐字歌词首字抬升和流体背景质感太顶了！',
    timeMs: Date.now() - 3600_000,
    likedCount: 2841,
    liked: true,
    replyCount: 32,
  },
  {
    id: 'c2',
    userNickname: 'HiRes 发烧友',
    userAvatarUrl: '',
    content: '开启 10 段均衡器「清晰人声」预设配合无损 FLAC，木吉他扫弦的泛音细节非常清透。',
    timeMs: Date.now() - 86400_000,
    likedCount: 916,
    liked: false,
    replyCount: 11,
  },
];

export const AppShell: React.FC = () => {
  const [isDark, setIsDark] = useState(false);
  const [activeTab, setActiveTab] = useState<ShellTabId>('home');
  const [scrollProgress, setScrollProgress] = useState(0);
  const [detailView, setDetailView] = useState<DetailViewState>(null);

  // Playback & Queue state
  const [queueState, setQueueState] = useState<QueueState>(() => createInitialQueueState(SEED_TRACKS));
  const [isPlaying, setIsPlaying] = useState(true);
  const [currentTimeMs, setCurrentTimeMs] = useState(18_400);
  const [durationMs, setDurationMs] = useState(269_000);
  const [volume, setVolume] = useState(0.82);
  const [likedIds, setLikedIds] = useState<Set<string>>(() => new Set(['0039MnYb0qxYhV', '002B2EAA3brD5b']));

  // Fullscreen Tablet Player state
  const [playerOpen, setPlayerOpen] = useState(false);
  const [tabletDetailMode, setTabletDetailMode] = useState<TabletDetailMode>('lyrics');
  const [rawLyricPayload, setRawLyricPayload] = useState<{ ttml?: string; qrc?: string; lrc?: string; tlyric?: string; romalrc?: string; yrc?: string }>({
    ttml: DEMO_KARAOKE_TTML,
  });
  const [showTranslation, setShowTranslation] = useState(true);
  const [showRomanization, setShowRomanization] = useState(false);

  // Settings & Desktop Native state
  const [settingsSection, setSettingsSection] = useState<SettingsSection>('overview');
  const [frameRateMode, setFrameRateMode] = useState<DynamicFrameRateMode>('standard_60');
  const [defaultQuality, setDefaultQuality] = useState<AudioQuality>('sq_flac');
  const [crossfadeSec, setCrossfadeSec] = useState(2);
  const [eqConfig, setEqConfig] = useState<EqualizerConfig>({
    enabled: true,
    preampDb: 0,
    gains: [-1, 1.5, 3, 2.5, 1, -0.5, -1, 1, 2, 2.5],
  });
  const [lyricFontSize, setLyricFontSize] = useState(30);
  const [lyricOffsetMs, setLyricOffsetMs] = useState(0);
  const [desktopLyricsOpen, setDesktopLyricsOpen] = useState(false);
  const [desktopLyricsLocked, setDesktopLyricsLocked] = useState(false);
  const [betaUpdates, setBetaUpdates] = useState(false);
  const [updateDialogOpen, setUpdateDialogOpen] = useState(false);

  // Sources, Local Library, Downloads & Logs
  const [sources, setSources] = useState<SourcePluginInfo[]>([
    {
      id: 'org.meilox.qqmusic',
      providerId: 'qqmusic',
      name: 'QQ 音乐',
      author: 'MeiloX contributors',
      version: '0.6.1',
      description: '内置 .meisource 音源包，支持个性化推荐、榜单、搜索、逐字歌词与高品音质。',
      enabled: true,
      builtIn: true,
      capabilities: ['catalog.search', 'feed.home', 'lyrics.get', 'playback.resolve'],
      hasSession: false,
    },
  ]);
  const [activeSource, setActiveSource] = useState('qqmusic');
  const [localFolders, setLocalFolders] = useState<string[]>([]);
  const [localTracks, setLocalTracks] = useState<Track[]>([]);
  const [downloads, setDownloads] = useState<DownloadTask[]>([]);
  const [downloadDir, setDownloadDir] = useState('');
  const [logs, setLogs] = useState<string[]>([]);
  const [forcedLens, setForcedLens] = useState<{ index: number; velocityX?: number } | null>(null);

  const engineRef = useRef<QoreAudioEngine | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const currentTrack = queueState.tracks[queueState.currentIndex] ?? SEED_TRACKS[0];
  const parsedLyrics = useMemo(() => parseLyricsAuto(rawLyricPayload), [rawLyricPayload]);

  // Apply theme attribute
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
  }, [isDark]);

  // Load initial native state from Electron main process
  useEffect(() => {
    window.qoreDesktop?.listSources?.().then((list: SourcePluginInfo[]) => {
      if (Array.isArray(list) && list.length > 0) setSources(list);
    }).catch(() => {});
    window.qoreDesktop?.listDownloads?.().then((list: DownloadTask[]) => {
      if (Array.isArray(list)) setDownloads(list);
    }).catch(() => {});
    window.qoreDesktop?.getDownloadDir?.().then((dir: string) => {
      if (dir) setDownloadDir(dir);
    }).catch(() => {});
    window.qoreDesktop?.getLogs?.().then((list: string[]) => {
      if (Array.isArray(list)) setLogs(list);
    }).catch(() => {});
  }, []);

  // Initialize high-precision AudioEngine
  useEffect(() => {
    const engine = new QoreAudioEngine();
    engineRef.current = engine;
    engine.setVolume(volume);
    engine.setEqualizer(eqConfig);
    engine.setCrossfadeSeconds(crossfadeSec);
    engine.onPlayStateChange = (playing) => setIsPlaying(playing);
    engine.onEnded = () => {
      setQueueState((prev) => {
        const nextIdx = getNextIndex(prev, false);
        if (nextIdx < 0) return prev;
        return {
          ...prev,
          currentIndex: nextIdx,
          history: recordHistory(prev.history, prev.tracks[nextIdx]),
        };
      });
    };
    return () => {
      engineRef.current = null;
    };
  }, []);

  // Sync EQ & crossfade changes to Web Audio graph
  useEffect(() => {
    engineRef.current?.setEqualizer(eqConfig);
  }, [eqConfig]);

  useEffect(() => {
    engineRef.current?.setCrossfadeSeconds(crossfadeSec);
  }, [crossfadeSec]);

  // High-precision VSync rAF loop for silky 60/120/144/240Hz word-by-word lyrics & desktop floating lyrics
  useEffect(() => {
    let rafId = 0;
    let lastLyricSent = '';
    const tick = () => {
      if (engineRef.current && isPlaying && (playerOpen || desktopLyricsOpen)) {
        const ms = engineRef.current.getPreciseTimeMs();
        setCurrentTimeMs(ms);
        setDurationMs(engineRef.current.getDurationMs());

        if (desktopLyricsOpen && parsedLyrics.lines.length > 0) {
          const { anchorIndex } = evaluateLyricTimeline(parsedLyrics.lines, ms, lyricOffsetMs);
          const line = parsedLyrics.lines[anchorIndex];
          if (line && line.text !== lastLyricSent) {
            lastLyricSent = line.text;
            window.qoreDesktop?.updateDesktopLyrics?.({
              line: line.text,
              translation: showTranslation ? line.translation : '',
              title: currentTrack.title,
            });
          }
        }
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, playerOpen, desktopLyricsOpen, parsedLyrics, lyricOffsetMs, showTranslation, currentTrack.title]);

  const playTrackFromQueue = useCallback(async (track: Track, list?: Track[]) => {
    setQueueState((prev) => {
      const tracks = list && list.length > 0 ? list : prev.tracks.some((t) => t.id === track.id) ? prev.tracks : [track, ...prev.tracks];
      const idx = Math.max(0, tracks.findIndex((t) => t.id === track.id));
      return {
        ...prev,
        tracks,
        currentIndex: idx,
        shuffleOrder: buildShuffleOrder(tracks.length, idx),
        history: recordHistory(prev.history, track),
      };
    });

    // Resolve stream URL (local file / NetEase / .meisource playback.resolve with automatic quality fallback)
    let streamUrl: string | null = null;
    if (track.localPath) {
      streamUrl = `qore-local://file/${encodeURIComponent(track.localPath)}`;
    } else if (track.providerId === 'netease' && window.qoreDesktop?.neteasePlayUrl) {
      streamUrl = await window.qoreDesktop.neteasePlayUrl(track.id).catch(() => null);
    } else if (track.providerId === 'qqmusic' && window.qoreDesktop?.invokeSource) {
      const qualityChain = ['flac', 'mp3_320', 'mp3_128'];
      for (const q of qualityChain) {
        const res: any = await window.qoreDesktop
          .invokeSource('qqmusic', 'playback.resolve', { trackId: track.id, quality: q })
          .catch(() => null);
        if (res?.url) {
          streamUrl = res.url;
          break;
        }
      }
    }

    await engineRef.current?.loadAndPlay(track, streamUrl);
    setDurationMs(track.durationMs > 0 ? track.durationMs : 269_000);

    // Load live lyrics (TTML / QRC / YRC / LRC)
    if (track.lyricHint) {
      setRawLyricPayload({ ttml: track.lyricHint });
    } else if (track.providerId === 'netease' && window.qoreDesktop?.neteaseLyrics) {
      const lyr = await window.qoreDesktop.neteaseLyrics(track.id).catch(() => null);
      if (lyr && (lyr.yrc || lyr.lrc)) setRawLyricPayload(lyr);
      else setRawLyricPayload({ ttml: DEMO_KARAOKE_TTML });
    } else if (track.providerId === 'qqmusic' && window.qoreDesktop?.invokeSource) {
      const lyr: any = await window.qoreDesktop
        .invokeSource('qqmusic', 'lyrics.get', { trackId: track.id })
        .catch(() => null);
      if (lyr && (lyr.ttml || lyr.qrc || lyr.lrc || lyr.lyric)) {
        setRawLyricPayload({
          ttml: lyr.ttml,
          qrc: lyr.qrc,
          lrc: lyr.lrc ?? lyr.lyric,
          tlyric: lyr.translation ?? lyr.tlyric,
          romalrc: lyr.romanization ?? lyr.romalrc,
        });
      } else {
        setRawLyricPayload({ ttml: DEMO_KARAOKE_TTML });
      }
    } else {
      setRawLyricPayload({ ttml: DEMO_KARAOKE_TTML });
    }
  }, []);

  const handleTogglePlay = useCallback(() => {
    engineRef.current?.togglePlayPause();
  }, []);

  const handleNext = useCallback(() => {
    const nextIdx = getNextIndex(queueState, true);
    if (nextIdx >= 0 && queueState.tracks[nextIdx]) {
      playTrackFromQueue(queueState.tracks[nextIdx]);
    }
  }, [queueState, playTrackFromQueue]);

  const handlePrev = useCallback(() => {
    const prevIdx = getPreviousIndex(queueState);
    if (prevIdx >= 0 && queueState.tracks[prevIdx]) {
      playTrackFromQueue(queueState.tracks[prevIdx]);
    }
  }, [queueState, playTrackFromQueue]);

  // Listen for global media keys & tray controls
  useEffect(() => {
    return window.qoreDesktop?.onMediaKey?.((action: 'playpause' | 'next' | 'prev') => {
      if (action === 'playpause') handleTogglePlay();
      else if (action === 'next') handleNext();
      else if (action === 'prev') handlePrev();
    });
  }, [handleTogglePlay, handleNext, handlePrev]);

  // Debug hook for automated real-window screenshots
  useEffect(() => {
    window.__qoreDebug = {
      setTheme: (theme) => setIsDark(theme === 'dark'),
      setTab: (tab) => {
        setDetailView(null);
        setActiveTab(tab);
        if (scrollRef.current) scrollRef.current.scrollTop = 0;
        setScrollProgress(0);
      },
      setForcedLens: (state) => setForcedLens(state),
      setScrollTop: (y) => {
        if (scrollRef.current) {
          scrollRef.current.scrollTop = y;
          setScrollProgress(Math.min(1, y / 56));
        }
      },
      setDialogOpen: (open) => setUpdateDialogOpen(open),
      setPlayerOpen: (open, detail) => {
        setPlayerOpen(open);
        if (detail) setTabletDetailMode(detail);
      },
      setLyricDemoTime: (ms) => {
        setCurrentTimeMs(ms);
        engineRef.current?.seekToMs(ms);
      },
      setSettingsSection: (sec) => setSettingsSection(sec),
    };
    return () => {
      delete window.__qoreDebug;
    };
  }, []);

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    setScrollProgress(Math.min(1, e.currentTarget.scrollTop / 56));
  };

  const handleTabChange = (tab: ShellTabId) => {
    setDetailView(null);
    setActiveTab(tab);
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
    setScrollProgress(0);
  };

  const handleAddLocalFolder = async () => {
    const dir = await window.qoreDesktop?.pickLocalFolder?.();
    if (!dir) return;
    const nextDirs = Array.from(new Set([...localFolders, dir]));
    setLocalFolders(nextDirs);
    const scanned = await window.qoreDesktop?.scanLocalFolders?.(nextDirs);
    if (Array.isArray(scanned)) setLocalTracks(scanned);
  };

  const handleRescanLocal = async () => {
    if (localFolders.length === 0) return;
    const scanned = await window.qoreDesktop?.scanLocalFolders?.(localFolders);
    if (Array.isArray(scanned)) setLocalTracks(scanned);
  };

  const handleOpenWebLogin = async (provider: 'qqmusic' | 'netease') => {
    await window.qoreDesktop?.openWebLogin?.(provider);
    const updated = await window.qoreDesktop?.listSources?.();
    if (Array.isArray(updated)) setSources(updated);
  };

  const likedTracks = useMemo(
    () => queueState.tracks.filter((t) => likedIds.has(t.id)),
    [queueState.tracks, likedIds],
  );

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        position: 'relative',
        background: 'var(--bg-page)',
        color: 'var(--text-primary)',
        transition: 'background 240ms ease, color 240ms ease',
      }}
    >
      <TitleBar />

      {/* Main Scrollable Viewport */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        style={{
          flex: 1,
          overflowY: 'auto',
          overflowX: 'hidden',
          position: 'relative',
        }}
      >
        <CollapsibleHeader
          title={detailView ? '详情' : TAB_TITLES[activeTab]}
          scrollProgress={scrollProgress}
          isDark={isDark}
          onBack={detailView ? () => setDetailView(null) : activeTab === 'search' ? () => handleTabChange('home') : undefined}
          actions={[
            {
              id: 'theme',
              icon: isDark ? 'sun' : 'moon',
              label: isDark ? '切换浅色外观' : '切换深色外观',
              onClick: () => setIsDark((d) => !d),
            },
            {
              id: 'account',
              icon: 'person',
              label: '账号与登录',
              onClick: () => setDetailView({ kind: 'account' }),
            },
          ]}
        />

        {detailView ? (
          <DetailOverlay
            detail={detailView}
            onClose={() => setDetailView(null)}
            onPlayTrack={playTrackFromQueue}
            onPlayNext={(track) => setQueueState((prev) => insertPlayNext(prev, track))}
            onOpenWebLogin={handleOpenWebLogin}
          />
        ) : (
          <>
            {activeTab === 'home' && (
              <HomeView
                activeSource={activeSource}
                onSelectTrack={playTrackFromQueue}
                onOpenPlaylist={(pl) => setDetailView({ kind: 'playlist', playlist: pl })}
              />
            )}

            {activeTab === 'find_music' && (
              <ExplorePage
                sources={sources}
                activeSource={activeSource}
                onChangeSource={setActiveSource}
                onOpenPlaylist={(pl: PlaylistSummary) => setDetailView({ kind: 'playlist', playlist: pl })}
              />
            )}

            {activeTab === 'library' && (
              <LibraryPage
                likedTracks={likedTracks}
                playlists={SEED_PLAYLISTS}
                history={queueState.history}
                downloads={downloads}
                localFolders={localFolders}
                localTracks={localTracks}
                onAddLocalFolder={handleAddLocalFolder}
                onRescanLocal={handleRescanLocal}
                onPlayTrack={playTrackFromQueue}
                onOpenPlaylist={(pl) => setDetailView({ kind: 'playlist', playlist: pl })}
                onOpenSpecialRoute={(route) => setDetailView({ kind: route })}
              />
            )}

            {activeTab === 'search' && (
              <SearchPage
                activeSource={activeSource}
                onChangeSource={setActiveSource}
                onPlayTrack={playTrackFromQueue}
                onPlayNext={(track) => setQueueState((prev) => insertPlayNext(prev, track))}
              />
            )}

            {activeTab === 'setting' && (
              <SettingsPage
                section={settingsSection}
                onChangeSection={(sec) => {
                  setSettingsSection(sec);
                  if (sec === 'logs') {
                    window.qoreDesktop?.getLogs?.().then((l: string[]) => Array.isArray(l) && setLogs(l)).catch(() => {});
                  }
                }}
                isDark={isDark}
                onToggleDark={setIsDark}
                frameRateMode={frameRateMode}
                onChangeFrameRateMode={setFrameRateMode}
                defaultQuality={defaultQuality}
                onChangeDefaultQuality={setDefaultQuality}
                crossfadeSec={crossfadeSec}
                onChangeCrossfadeSec={setCrossfadeSec}
                eqConfig={eqConfig}
                onChangeEqConfig={setEqConfig}
                lyricFontSize={lyricFontSize}
                onChangeLyricFontSize={setLyricFontSize}
                lyricOffsetMs={lyricOffsetMs}
                onChangeLyricOffsetMs={setLyricOffsetMs}
                desktopLyricsOpen={desktopLyricsOpen}
                desktopLyricsLocked={desktopLyricsLocked}
                onToggleDesktopLyrics={async (open) => {
                  const res = await window.qoreDesktop?.toggleDesktopLyrics?.(open);
                  setDesktopLyricsOpen(Boolean(res));
                }}
                onToggleDesktopLyricsLock={async (locked) => {
                  await window.qoreDesktop?.setDesktopLyricsLock?.(locked);
                  setDesktopLyricsLocked(locked);
                }}
                betaUpdates={betaUpdates}
                onToggleBetaUpdates={setBetaUpdates}
                sources={sources}
                onImportSource={async () => {
                  await window.qoreDesktop?.importSource?.();
                  const list = await window.qoreDesktop?.listSources?.();
                  if (Array.isArray(list)) setSources(list);
                }}
                onToggleSource={async (providerId, enabled) => {
                  await window.qoreDesktop?.toggleSource?.(providerId, enabled);
                  setSources((prev) => prev.map((s) => (s.providerId === providerId ? { ...s, enabled } : s)));
                }}
                onOpenWebLogin={handleOpenWebLogin}
                downloadDir={downloadDir}
                onPickDownloadDir={async () => {
                  const dir = await window.qoreDesktop?.pickDownloadDir?.();
                  if (dir) setDownloadDir(dir);
                }}
                logs={logs}
                onCheckUpdate={() => setUpdateDialogOpen(true)}
              />
            )}
          </>
        )}
      </div>

      {/* Bottom Floating Liquid Glass Chrome (MiniPlayer + Interactive Capsule Tab Bar) */}
      <div
        style={{
          position: 'fixed',
          left: 0,
          right: 0,
          bottom: '16px',
          zIndex: 50,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '10px',
          pointerEvents: 'none',
        }}
      >
        <FloatingMiniPlayer
          title={currentTrack.title}
          artist={`${currentTrack.artists.map((a) => a.name).join(' / ')} · ${currentTrack.album.title}`}
          coverGradient="linear-gradient(135deg, #FF3B30 0%, #FF9F0A 100%)"
          isPlaying={isPlaying}
          isDark={isDark}
          onTogglePlay={handleTogglePlay}
          onNext={handleNext}
          onOpenPlayer={() => setPlayerOpen(true)}
        />

        <GlasmioTabBar
          activeTab={activeTab}
          onSelectTab={handleTabChange}
          isDark={isDark}
          forcedLensState={forcedLens}
        />
      </div>

      {/* 1:1 AppleMusicTabletLayout Fullscreen Player Sheet */}
      <AppleMusicTabletPlayer
        open={playerOpen}
        track={currentTrack}
        queue={queueState.tracks}
        currentIndex={queueState.currentIndex}
        isPlaying={isPlaying}
        currentTimeMs={currentTimeMs}
        durationMs={durationMs}
        volume={volume}
        playMode={queueState.playMode}
        liked={likedIds.has(currentTrack.id)}
        parsedLyrics={parsedLyrics}
        lyricOffsetMs={lyricOffsetMs}
        lyricFontSize={lyricFontSize}
        lyricFontWeight={700}
        showTranslation={showTranslation}
        showRomanization={showRomanization}
        frameRateMode={frameRateMode}
        detailMode={tabletDetailMode}
        onChangeDetailMode={setTabletDetailMode}
        onClose={() => setPlayerOpen(false)}
        onTogglePlay={handleTogglePlay}
        onPrev={handlePrev}
        onNext={handleNext}
        onSeekMs={(ms) => {
          setCurrentTimeMs(ms);
          engineRef.current?.seekToMs(ms);
        }}
        onVolumeChange={(v) => {
          setVolume(v);
          engineRef.current?.setVolume(v);
        }}
        onCyclePlayMode={() =>
          setQueueState((prev) => ({
            ...prev,
            playMode: prev.playMode === 'list_loop' ? 'single_loop' : 'list_loop',
          }))
        }
        onToggleShuffle={() =>
          setQueueState((prev) => ({
            ...prev,
            playMode: prev.playMode === 'shuffle' ? 'list_loop' : 'shuffle',
            shuffleOrder: buildShuffleOrder(prev.tracks.length, prev.currentIndex),
          }))
        }
        onToggleLike={() =>
          setLikedIds((prev) => {
            const next = new Set(prev);
            if (next.has(currentTrack.id)) next.delete(currentTrack.id);
            else next.add(currentTrack.id);
            return next;
          })
        }
        onToggleTranslation={() => setShowTranslation((v) => !v)}
        onToggleRomanization={() => setShowRomanization((v) => !v)}
        onSelectQueueIndex={(idx) => {
          const target = queueState.tracks[idx];
          if (target) playTrackFromQueue(target);
        }}
        onRemoveQueueIndex={(idx) => setQueueState((prev) => removeQueueTrack(prev, idx))}
        onOpenComments={() => {
          setPlayerOpen(false);
          setDetailView({ kind: 'comments', track: currentTrack, comments: DEMO_COMMENTS });
        }}
      />

      {/* Apple-Style Liquid Glass Update Alert Dialog */}
      <GlasmioAlertDialog
        open={updateDialogOpen}
        title="发现新版本 v1.1.0"
        message={'Qore Music 桌面版（Electron）已完成全量重构\n包含 Glasmio 液态玻璃、.meisource 运行时、10 段 EQ 与逐字歌词引擎'}
        secondaryLabel="稍后再说"
        primaryLabel="前往 GitHub"
        isDark={isDark}
        onSecondary={() => setUpdateDialogOpen(false)}
        onPrimary={() => {
          setUpdateDialogOpen(false);
          window.qoreDesktop?.openExternal?.('https://github.com/liupoxiao/qore-music');
        }}
      />
    </div>
  );
};
