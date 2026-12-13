import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  computeWordMotion,
  evaluateLyricTimeline,
  LyricLine,
  ParsedLyrics,
} from '@core/lyrics/parser';

export interface KaraokeLyricsViewProps {
  parsed: ParsedLyrics;
  currentTimeMs: number;
  userOffsetMs: number;
  showTranslation: boolean;
  showRomanization: boolean;
  fontSizePx?: number;
  fontWeight?: number;
  harmonyScale?: number;
  onSeekMs: (ms: number) => void;
}

export const KaraokeLyricsView: React.FC<KaraokeLyricsViewProps> = ({
  parsed,
  currentTimeMs,
  userOffsetMs,
  showTranslation,
  showRomanization,
  fontSizePx = 30,
  fontWeight = 700,
  harmonyScale = 0.72,
  onSeekMs,
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const lineRefs = useRef<Array<HTMLDivElement | null>>([]);
  const [userScrolling, setUserScrolling] = useState(false);
  const resumeTimerRef = useRef<number | null>(null);

  const { effectiveTimeMs, activeIndices, anchorIndex } = useMemo(
    () => evaluateLyricTimeline(parsed.lines, currentTimeMs, userOffsetMs),
    [parsed.lines, currentTimeMs, userOffsetMs],
  );

  const activeSet = useMemo(() => new Set(activeIndices), [activeIndices]);

  // Smoothly scroll viewport to earliest unfinished active line (unless user is manually browsing)
  useEffect(() => {
    if (userScrolling) return;
    const container = scrollRef.current;
    const target = lineRefs.current[anchorIndex];
    if (!container || !target) return;
    const targetTop = target.offsetTop - container.clientHeight * 0.34;
    container.scrollTo({
      top: Math.max(0, targetTop),
      behavior: 'smooth',
    });
  }, [anchorIndex, userScrolling]);

  const handleManualScroll = () => {
    setUserScrolling(true);
    if (resumeTimerRef.current) window.clearTimeout(resumeTimerRef.current);
    resumeTimerRef.current = window.setTimeout(() => {
      setUserScrolling(false);
    }, 3200);
  };

  useEffect(() => {
    return () => {
      if (resumeTimerRef.current) window.clearTimeout(resumeTimerRef.current);
    };
  }, []);

  if (parsed.lines.length === 0) {
    return (
      <div
        style={{
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'rgba(255,255,255,0.52)',
          fontSize: '20px',
          fontWeight: 600,
        }}
      >
        纯音乐，请欣赏
      </div>
    );
  }

  return (
    <div
      ref={scrollRef}
      onWheel={handleManualScroll}
      onTouchMove={handleManualScroll}
      style={{
        height: '100%',
        overflowY: 'auto',
        padding: '120px 20px 220px 10px',
        maskImage: 'linear-gradient(180deg, transparent 0%, #000 13%, #000 84%, transparent 100%)',
        WebkitMaskImage: 'linear-gradient(180deg, transparent 0%, #000 13%, #000 84%, transparent 100%)',
        scrollbarWidth: 'none',
      }}
    >
      {parsed.lines.map((line: LyricLine, idx: number) => {
        const isActive = activeSet.has(idx);
        const dist = Math.abs(idx - anchorIndex);
        // Far-line depth-of-field blur (0px on active, subtle blur on distant lines unless user is browsing)
        const dofBlur = isActive || userScrolling ? 0 : Math.min(3.2, Math.max(0, (dist - 1) * 0.85));
        const baseOpacity = isActive ? 1 : userScrolling ? 0.68 : Math.max(0.24, 0.56 - dist * 0.08);
        const lineFontSize = line.isBackground ? Math.round(fontSizePx * harmonyScale) : fontSizePx;
        const lineWeight = line.isBackground ? Math.max(500, fontWeight - 100) : fontWeight;

        return (
          <div
            key={line.id}
            ref={(el) => {
              lineRefs.current[idx] = el;
            }}
            onClick={() => {
              setUserScrolling(false);
              onSeekMs(line.startMs);
            }}
            style={{
              marginBottom: line.isBackground ? '14px' : '24px',
              textAlign: line.isDuetRight ? 'right' : 'left',
              cursor: 'pointer',
              opacity: baseOpacity,
              filter: dofBlur > 0.05 ? `blur(${dofBlur.toFixed(2)}px)` : 'none',
              transform: isActive ? 'scale(1.02)' : 'scale(0.985)',
              transformOrigin: line.isDuetRight ? 'right center' : 'left center',
              transition: 'opacity 320ms ease, filter 320ms ease, transform 360ms cubic-bezier(0.22, 1.15, 0.36, 1)',
            }}
          >
            {/* Main / Word-by-Word Karaoke Line */}
            <div
              style={{
                fontSize: `${lineFontSize}px`,
                fontWeight: lineWeight,
                lineHeight: 1.32,
                letterSpacing: '0.2px',
                color: '#FFFFFF',
                textShadow: isActive ? '0 0 22px rgba(255,255,255,0.28)' : 'none',
              }}
            >
              {line.words.length > 0 && isActive ? (
                line.words.map((word, wIdx) => {
                  const { sweepProgress, liftProgress } = computeWordMotion(
                    word,
                    wIdx === 0,
                    effectiveTimeMs,
                  );
                  const pct = (sweepProgress * 100).toFixed(1);
                  const liftPx = -(liftProgress * 3.8);
                  return (
                    <span
                      key={`${line.id}-w-${wIdx}`}
                      style={{
                        display: 'inline-block',
                        whiteSpace: 'pre-wrap',
                        transform: `translateY(${liftPx.toFixed(2)}px)`,
                        backgroundImage: `linear-gradient(90deg, rgba(255,255,255,1) 0%, rgba(255,255,255,1) ${pct}%, rgba(255,255,255,0.34) ${Math.min(100, Number(pct) + 9)}%, rgba(255,255,255,0.34) 100%)`,
                        WebkitBackgroundClip: 'text',
                        backgroundClip: 'text',
                        color: 'transparent',
                        transition: 'transform 110ms ease-out',
                      }}
                    >
                      {word.text}
                    </span>
                  );
                })
              ) : (
                <span>{line.text}</span>
              )}
            </div>

            {/* Romanization */}
            {showRomanization && line.romanization && (
              <div
                style={{
                  fontSize: `${Math.max(13, Math.round(lineFontSize * 0.48))}px`,
                  fontWeight: 500,
                  color: 'rgba(255,255,255,0.62)',
                  marginTop: '4px',
                  lineHeight: 1.35,
                }}
              >
                {line.romanization}
              </div>
            )}

            {/* Translation */}
            {showTranslation && line.translation && (
              <div
                style={{
                  fontSize: `${Math.max(15, Math.round(lineFontSize * 0.56))}px`,
                  fontWeight: 500,
                  color: isActive ? 'rgba(255,255,255,0.86)' : 'rgba(255,255,255,0.52)',
                  marginTop: '5px',
                  lineHeight: 1.4,
                }}
              >
                {line.translation}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
