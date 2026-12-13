import React, { useCallback, useEffect, useRef, useState } from 'react';
import { DEFAULT_PRIMARY_TABS, ShellTabId } from '@core/types/navigation';
import { GlasmioSurface } from './GlasmioSurface';
import { SfIcon } from './SfIcons';

export interface GlasmioTabBarProps {
  activeTab: ShellTabId;
  onSelectTab: (tab: ShellTabId) => void;
  isDark: boolean;
  /** Optional debug/screenshot hook to inspect the lifted convex-lens bubble at a specific fractional index & velocity. */
  forcedLensState?: { index: number; velocityX?: number } | null;
}

const CAPSULE_HEIGHT = 64;
const CAPSULE_PAD_X = 8;
const TAB_WIDTH = 78;
const TAB_COUNT = DEFAULT_PRIMARY_TABS.length;
const CAPSULE_WIDTH = TAB_COUNT * TAB_WIDTH + CAPSULE_PAD_X * 2;
const LENS_WIDTH = 112;
const LENS_HEIGHT = 82;

export const GlasmioTabBar: React.FC<GlasmioTabBarProps> = ({
  activeTab,
  onSelectTab,
  isDark,
  forcedLensState = null,
}) => {
  const activePrimaryIndex = DEFAULT_PRIMARY_TABS.findIndex((t) => t.id === activeTab);
  const [dragging, setDragging] = useState(false);
  const [lensIndex, setLensIndex] = useState<number>(activePrimaryIndex >= 0 ? activePrimaryIndex : 0);
  const [velocityX, setVelocityX] = useState(0);

  const capsuleRef = useRef<HTMLDivElement>(null);
  const lastXRef = useRef(0);
  const lastTimeRef = useRef(0);
  const pointerIdRef = useRef<number | null>(null);

  useEffect(() => {
    if (!dragging && activePrimaryIndex >= 0) {
      setLensIndex(activePrimaryIndex);
    }
  }, [activePrimaryIndex, dragging]);

  const computeFractionFromClientX = useCallback((clientX: number) => {
    const el = capsuleRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const relX = clientX - rect.left - CAPSULE_PAD_X - TAB_WIDTH / 2;
    const raw = relX / TAB_WIDTH;
    return Math.max(0, Math.min(TAB_COUNT - 1, raw));
  }, []);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      pointerIdRef.current = e.pointerId;
      lastXRef.current = e.clientX;
      lastTimeRef.current = performance.now();
      setDragging(true);
      setVelocityX(0);
      setLensIndex(computeFractionFromClientX(e.clientX));
    },
    [computeFractionFromClientX],
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!dragging || pointerIdRef.current !== e.pointerId) return;
      const now = performance.now();
      const dt = Math.max(now - lastTimeRef.current, 8);
      const dx = e.clientX - lastXRef.current;
      const vx = Math.max(-1.8, Math.min(1.8, (dx / dt) * 1.4));
      lastXRef.current = e.clientX;
      lastTimeRef.current = now;
      setVelocityX(vx);
      setLensIndex(computeFractionFromClientX(e.clientX));
    },
    [dragging, computeFractionFromClientX],
  );

  const finishDrag = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!dragging || pointerIdRef.current !== e.pointerId) return;
      pointerIdRef.current = null;
      const finalFrac = computeFractionFromClientX(e.clientX);
      const snapped = Math.round(finalFrac);
      setDragging(false);
      setVelocityX(0);
      setLensIndex(snapped);
      const targetTab = DEFAULT_PRIMARY_TABS[snapped];
      if (targetTab) {
        onSelectTab(targetTab.id);
      }
    },
    [dragging, computeFractionFromClientX, onSelectTab],
  );

  const isLifted = dragging || forcedLensState !== null;
  const effectiveIndex = forcedLensState !== null ? forcedLensState.index : lensIndex;
  const effectiveVel = forcedLensState !== null ? (forcedLensState.velocityX ?? 0) : velocityX;

  // Velocity-driven jelly stretch (1:1 Glasmio DampedDragAnimation feel)
  const stretch = Math.min(Math.abs(effectiveVel) * 0.12, 0.15);
  const scaleX = isLifted ? 1.0 + stretch : 1.0;
  const scaleY = isLifted ? 1.0 - stretch * 0.35 : 1.0;

  const lensCenterX = CAPSULE_PAD_X + effectiveIndex * TAB_WIDTH + TAB_WIDTH / 2;
  const effectiveLensW = LENS_WIDTH * scaleX;
  const clipLeft = Math.max(0, lensCenterX - effectiveLensW / 2);
  const clipRight = Math.max(0, CAPSULE_WIDTH - (lensCenterX + effectiveLensW / 2));
  const isSearchActive = activeTab === 'search';

  const renderTabRow = (mode: 'base' | 'redLens') => (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        width: '100%',
        height: '100%',
        padding: `0 ${CAPSULE_PAD_X}px`,
      }}
    >
      {DEFAULT_PRIMARY_TABS.map((tab, idx) => {
        const isRestingActive = !isLifted && !isSearchActive && idx === activePrimaryIndex;
        const isRed = mode === 'redLens' || isRestingActive;
        return (
          <div
            key={`${mode}-${tab.id}`}
            data-testid={mode === 'base' ? `tab-item-${tab.id}` : undefined}
            style={{
              width: `${TAB_WIDTH}px`,
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '3px',
              color: isRed ? 'var(--accent)' : 'var(--text-primary)',
            }}
          >
            <SfIcon name={tab.symbol} size={23} filled />
            <span
              style={{
                fontSize: '11px',
                fontWeight: isRed ? 600 : 500,
                lineHeight: 1.1,
              }}
            >
              {tab.label}
            </span>
          </div>
        );
      })}
    </div>
  );

  return (
    <div
      data-testid="glasmio-tab-bar"
      style={{
        position: 'relative',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '12px',
        pointerEvents: 'auto',
      }}
    >
      {/* Main 4-Tab Liquid Glass Capsule */}
      <div
        ref={capsuleRef}
        style={{
          position: 'relative',
          width: `${CAPSULE_WIDTH}px`,
          height: `${CAPSULE_HEIGHT}px`,
          touchAction: 'none',
          cursor: dragging ? 'grabbing' : 'pointer',
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
      >
        {/* Layer 1: Crystal-white resting liquid glass capsule + resting active pill */}
        <GlasmioSurface
          variant="capsule"
          isDark={isDark}
          borderRadius={999}
          style={{ width: '100%', height: '100%' }}
        >
          {activePrimaryIndex >= 0 && (
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                left: `${CAPSULE_PAD_X + activePrimaryIndex * TAB_WIDTH + 1}px`,
                top: '5px',
                width: `${TAB_WIDTH - 2}px`,
                height: `${CAPSULE_HEIGHT - 10}px`,
                borderRadius: '999px',
                background: 'var(--glass-pill-active)',
                opacity: isLifted ? 0 : 1,
                transition: 'left 300ms cubic-bezier(0.22, 1.25, 0.36, 1), opacity 110ms ease',
                pointerEvents: 'none',
              }}
            />
          )}

          {/* Layer 2: Base Tab Icons (solid black/white outside the lens) */}
          {renderTabRow('base')}
        </GlasmioSurface>

        {/* Layer 3: Red Tab Icons Layer clipped EXACTLY to the lifted lens bounds!
            Matches Android frame_1.9s & 2.2s where icons split seamlessly between black (outside) & red (inside)! */}
        {isLifted && (
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: 0,
              zIndex: 15,
              pointerEvents: 'none',
              clipPath: `inset(-12px ${clipRight}px -12px ${clipLeft}px round 999px)`,
              WebkitClipPath: `inset(-12px ${clipRight}px -12px ${clipLeft}px round 999px)`,
              background: isDark ? 'rgba(28,28,30,0.42)' : 'rgba(255,255,255,0.72)',
              borderRadius: '999px',
            }}
          >
            {renderTabRow('redLens')}
          </div>
        )}

        {/* Layer 4: REAL Optical Convex-Lens Glass Droplet sitting ON TOP OF both icon layers (zIndex: 30)!
            Its backdrop-filter physically magnifies, bends, and chromatically disperses the actual red/black icons! */}
        <div
          data-testid="glasmio-lifted-lens"
          aria-hidden="true"
          style={{
            position: 'absolute',
            left: `${lensCenterX}px`,
            top: '50%',
            width: `${LENS_WIDTH}px`,
            height: `${LENS_HEIGHT}px`,
            transform: `translate(-50%, -50%) scale(${scaleX}, ${scaleY})`,
            opacity: isLifted ? 1 : 0,
            pointerEvents: 'none',
            zIndex: 30,
            transition: dragging
              ? 'opacity 100ms ease'
              : 'opacity 160ms ease, transform 260ms cubic-bezier(0.22, 1.35, 0.36, 1)',
          }}
        >
          <GlasmioSurface
            variant="liftedLens"
            isDark={isDark}
            borderRadius={999}
            style={{ width: '100%', height: '100%' }}
          />
        </div>
      </div>

      {/* Independent Circular Liquid Glass Search Button (right of main capsule) */}
      <GlasmioSurface
        variant="button"
        isDark={isDark}
        borderRadius={999}
        data-testid="tab-search-button"
        onClick={() => onSelectTab('search')}
        style={{
          width: `${CAPSULE_HEIGHT}px`,
          height: `${CAPSULE_HEIGHT}px`,
          cursor: 'pointer',
          transform: isSearchActive ? 'scale(1.04)' : 'scale(1)',
          transition: 'transform 220ms cubic-bezier(0.22, 1.25, 0.36, 1)',
        }}
      >
        <SfIcon
          name="search"
          size={23}
          color={isSearchActive ? 'var(--accent)' : 'var(--text-primary)'}
        />
      </GlasmioSurface>
    </div>
  );
};
