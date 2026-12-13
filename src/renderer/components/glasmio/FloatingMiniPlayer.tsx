import React from 'react';
import { GlasmioSurface } from './GlasmioSurface';
import { SfIcon } from './SfIcons';

export interface FloatingMiniPlayerProps {
  title: string;
  artist: string;
  coverGradient: string;
  isPlaying: boolean;
  isDark: boolean;
  onTogglePlay: () => void;
  onNext: () => void;
  onOpenPlayer: () => void;
}

/**
 * 1:1 port of MiniPlayer.kt (Floating liquid glass capsule above the bottom navigation bar).
 */
export const FloatingMiniPlayer: React.FC<FloatingMiniPlayerProps> = ({
  title,
  artist,
  coverGradient,
  isPlaying,
  isDark,
  onTogglePlay,
  onNext,
  onOpenPlayer,
}) => {
  return (
    <GlasmioSurface
      variant="miniPlayer"
      isDark={isDark}
      borderRadius={999}
      data-testid="floating-mini-player"
      onClick={onOpenPlayer}
      style={{
        width: 'min(436px, calc(100vw - 48px))',
        height: '54px',
        cursor: 'pointer',
        pointerEvents: 'auto',
      }}
    >
      <div
        style={{
          width: '100%',
          height: '100%',
          padding: '0 14px 0 9px',
          display: 'flex',
          alignItems: 'center',
          gap: '11px',
        }}
      >
        {/* Artwork thumbnail (5px corner radius matching MiniPlayerArtworkCornerRadius) */}
        <div
          style={{
            width: '36px',
            height: '36px',
            borderRadius: '8px',
            background: coverGradient,
            boxShadow: '0 2px 8px rgba(0, 0, 0, 0.22)',
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <SfIcon name="musicNote" size={16} color="rgba(255,255,255,0.9)" />
        </div>

        {/* Title & Artist */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              fontSize: '13.5px',
              fontWeight: 600,
              color: 'var(--text-primary)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              lineHeight: 1.25,
            }}
          >
            {title}
          </div>
          <div
            style={{
              fontSize: '11.5px',
              color: 'var(--text-secondary)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              lineHeight: 1.2,
            }}
          >
            {artist}
          </div>
        </div>

        {/* Controls */}
        <div
          style={{ display: 'flex', alignItems: 'center', gap: '4px' }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            aria-label={isPlaying ? '暂停' : '播放'}
            onClick={onTogglePlay}
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '999px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--text-primary)',
            }}
          >
            <SfIcon name={isPlaying ? 'pause' : 'play'} size={19} />
          </button>
          <button
            aria-label="下一首"
            onClick={onNext}
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '999px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--text-primary)',
            }}
          >
            <SfIcon name="forward" size={19} />
          </button>
        </div>
      </div>
    </GlasmioSurface>
  );
};
