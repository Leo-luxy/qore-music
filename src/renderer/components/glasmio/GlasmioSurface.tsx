import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  generateDisplacementMapRgba,
  generateFresnelOverlayRgba,
} from '@core/glass/optics';

export type GlasmioVariant = 'capsule' | 'button' | 'miniPlayer' | 'dialog' | 'liftedLens';

export interface GlasmioSurfaceProps {
  variant?: GlasmioVariant;
  isDark: boolean;
  borderRadius?: number;
  className?: string;
  style?: React.CSSProperties;
  children?: React.ReactNode;
  onPointerDown?: React.PointerEventHandler<HTMLDivElement>;
  onPointerMove?: React.PointerEventHandler<HTMLDivElement>;
  onPointerUp?: React.PointerEventHandler<HTMLDivElement>;
  onPointerCancel?: React.PointerEventHandler<HTMLDivElement>;
  onClick?: React.MouseEventHandler<HTMLDivElement>;
  'data-testid'?: string;
}

interface VariantPreset {
  blurPx: number;
  bevelHeight: number;
  displacementScale: number;
  chromaticSpread: number;
  centerLensFactor: number;
  outerRimWidth: number;
  saturate: number;
  brightnessLight: number;
  brightnessDark: number;
  isClearLens: boolean;
}

/**
 * Calibrated 1:1 against real Qore Music Android (Glasmio 0.1.6) video & LensKt.class:
 * - Blur happens BEFORE displacement inside the SVG filter so the curved bevel stays razor-sharp
 * - Linear RGB arithmetic recombination (zero neon washout)
 * - Lifted convex lens has 0px blur, strong 32px bevel refraction + outer meniscus wrap
 */
const VARIANT_PRESETS: Record<GlasmioVariant, VariantPreset> = {
  capsule: {
    blurPx: 3.2,
    bevelHeight: 15,
    displacementScale: 16,
    chromaticSpread: 1.6,
    centerLensFactor: 0.0,
    outerRimWidth: 2.2,
    saturate: 1.45,
    brightnessLight: 1.02,
    brightnessDark: 1.08,
    isClearLens: false,
  },
  button: {
    blurPx: 3.2,
    bevelHeight: 13,
    displacementScale: 14,
    chromaticSpread: 1.4,
    centerLensFactor: 0.0,
    outerRimWidth: 2.0,
    saturate: 1.45,
    brightnessLight: 1.02,
    brightnessDark: 1.08,
    isClearLens: false,
  },
  miniPlayer: {
    blurPx: 3.6,
    bevelHeight: 14,
    displacementScale: 14,
    chromaticSpread: 1.4,
    centerLensFactor: 0.0,
    outerRimWidth: 2.0,
    saturate: 1.45,
    brightnessLight: 1.02,
    brightnessDark: 1.08,
    isClearLens: false,
  },
  dialog: {
    blurPx: 11.0,
    bevelHeight: 20,
    displacementScale: 16,
    chromaticSpread: 1.5,
    centerLensFactor: 0.0,
    outerRimWidth: 2.5,
    saturate: 1.6,
    brightnessLight: 1.02,
    brightnessDark: 1.08,
    isClearLens: false,
  },
  liftedLens: {
    blurPx: 0.0, // 100% crystal-clear center (zero fog, zero blur!)
    bevelHeight: 22,
    displacementScale: 38, // Strong optical bevel bending refracting the real tab icons underneath!
    chromaticSpread: 11.5, // Vivid RGB spectral dispersion on icons/text at curved glass rim (frame_1.9s / 2.2s / 3.1s)
    centerLensFactor: 0.22, // Real optical convex magnification of icons passing under the droplet!
    outerRimWidth: 4.5,
    saturate: 1.28,
    brightnessLight: 1.01,
    brightnessDark: 1.1,
    isClearLens: true,
  },
};

const displacementCache = new Map<string, string>();
const fresnelCache = new Map<string, string>();

function rgbaToDataUrl(rgba: Uint8ClampedArray, width: number, height: number): string {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  const imageData = new ImageData(new Uint8ClampedArray(rgba), width, height);
  ctx.putImageData(imageData, 0, 0);
  return canvas.toDataURL('image/png');
}

function getCachedDisplacementUrl(
  w: number,
  h: number,
  r: number,
  bevelHeight: number,
  centerLensFactor: number,
  outerRimWidth: number,
): string {
  // Generate at 2x HiDPI resolution to eliminate nearest-neighbor stair-stepping in feDisplacementMap!
  const scale = 2;
  const qw = Math.max(48, Math.round(w * scale));
  const qh = Math.max(48, Math.round(h * scale));
  const qr = Math.round(Math.min(r * scale, qw / 2, qh / 2));
  const key = `${qw}x${qh}_${qr}_${bevelHeight}_${centerLensFactor}_${outerRimWidth}`;
  const hit = displacementCache.get(key);
  if (hit) return hit;

  const rgba = generateDisplacementMapRgba({
    width: qw,
    height: qh,
    cornerRadius: qr,
    bevelHeight: bevelHeight * scale,
    refractionStrength: 1.0,
    centerLensFactor,
    outerRimWidth: outerRimWidth * scale,
  });
  const url = rgbaToDataUrl(rgba, qw, qh);
  if (displacementCache.size > 64) displacementCache.clear();
  displacementCache.set(key, url);
  return url;
}

function getCachedFresnelUrl(
  w: number,
  h: number,
  r: number,
  isDark: boolean,
  isClearLens: boolean,
): string {
  const scale = 2;
  const qw = Math.max(48, Math.round(w * scale));
  const qh = Math.max(48, Math.round(h * scale));
  const qr = Math.round(Math.min(r * scale, qw / 2, qh / 2));
  const key = `${qw}x${qh}_${qr}_${isDark ? 'd' : 'l'}_${isClearLens ? 'c' : 'n'}`;
  const hit = fresnelCache.get(key);
  if (hit) return hit;

  const rgba = generateFresnelOverlayRgba({
    width: qw,
    height: qh,
    cornerRadius: qr,
    isDark,
    isClearLens,
  });
  const url = rgbaToDataUrl(rgba, qw, qh);
  if (fresnelCache.size > 64) fresnelCache.clear();
  fresnelCache.set(key, url);
  return url;
}

export const GlasmioSurface: React.FC<GlasmioSurfaceProps> = ({
  variant = 'capsule',
  isDark,
  borderRadius = 999,
  className,
  style,
  children,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  onClick,
  'data-testid': dataTestId,
}) => {
  const rawId = useId();
  const filterId = `glasmio-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      const nw = Math.round(rect.width);
      const nh = Math.round(rect.height);
      setSize((prev) => (prev.w === nw && prev.h === nh ? prev : { w: nw, h: nh }));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const preset = VARIANT_PRESETS[variant];
  const effectiveRadius = useMemo(() => {
    if (size.w <= 0 || size.h <= 0) return borderRadius;
    return Math.min(borderRadius, size.w / 2, size.h / 2);
  }, [borderRadius, size.w, size.h]);

  const { dispUrl, fresnelUrl } = useMemo(() => {
    if (size.w < 16 || size.h < 16) return { dispUrl: '', fresnelUrl: '' };
    return {
      dispUrl: getCachedDisplacementUrl(
        size.w,
        size.h,
        effectiveRadius,
        preset.bevelHeight,
        preset.centerLensFactor,
        preset.outerRimWidth,
      ),
      fresnelUrl: getCachedFresnelUrl(size.w, size.h, effectiveRadius, isDark, preset.isClearLens),
    };
  }, [
    size.w,
    size.h,
    effectiveRadius,
    preset.bevelHeight,
    preset.centerLensFactor,
    preset.outerRimWidth,
    isDark,
    preset.isClearLens,
  ]);

  const brightness = isDark ? preset.brightnessDark : preset.brightnessLight;

  const tintBackground =
    variant === 'liftedLens'
      ? 'var(--glass-lens-tint)'
      : variant === 'dialog'
        ? 'var(--glass-dialog-tint)'
        : 'var(--glass-capsule-tint)';

  const boxShadow =
    variant === 'liftedLens'
      ? 'var(--glass-lens-shadow)'
      : 'var(--glass-capsule-shadow)';

  // Notice: blur happens INSIDE the SVG filter BEFORE displacement (1:1 Glasmio LensKt order!)
  const backdropFilter = dispUrl
    ? `url(#${filterId}) saturate(${preset.saturate}) brightness(${brightness})`
    : `blur(${preset.blurPx}px) saturate(${preset.saturate}) brightness(${brightness})`;

  const baseSource = preset.blurPx > 0 ? 'blurred' : 'SourceGraphic';

  return (
    <div
      ref={containerRef}
      data-testid={dataTestId}
      className={className}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onClick={onClick}
      style={{
        position: 'relative',
        borderRadius: `${effectiveRadius}px`,
        boxShadow,
        ...style,
      }}
    >
      {/* Glasmio 0.1.6 optical filter: Pre-Blur -> Quarter-Circle SDF Displacement -> Linear RGB Chromatic Dispersion */}
      {dispUrl && size.w > 0 && size.h > 0 && (
        <svg
          width="0"
          height="0"
          style={{ position: 'absolute', pointerEvents: 'none', overflow: 'hidden' }}
          aria-hidden="true"
        >
          <defs>
            <filter
              id={filterId}
              x="0%"
              y="0%"
              width="100%"
              height="100%"
              colorInterpolationFilters="sRGB"
            >
              {preset.blurPx > 0 && (
                <feGaussianBlur in="SourceGraphic" stdDeviation={preset.blurPx} result="blurred" />
              )}
              <feImage
                href={dispUrl}
                x="0"
                y="0"
                width={size.w}
                height={size.h}
                preserveAspectRatio="none"
                result="dispMapRaw"
              />
              {/* Smooth the 8-bit displacement vector field to completely eliminate stair-step jaggies on icons/text */}
              <feGaussianBlur in="dispMapRaw" stdDeviation="1.1" result="dispMap" />
              {/* Red channel */}
              <feDisplacementMap
                in={baseSource}
                in2="dispMap"
                scale={preset.displacementScale + preset.chromaticSpread}
                xChannelSelector="R"
                yChannelSelector="G"
                result="dispR"
              />
              <feColorMatrix
                in="dispR"
                type="matrix"
                values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0"
                result="onlyR"
              />
              {/* Green channel */}
              <feDisplacementMap
                in={baseSource}
                in2="dispMap"
                scale={preset.displacementScale}
                xChannelSelector="R"
                yChannelSelector="G"
                result="dispG"
              />
              <feColorMatrix
                in="dispG"
                type="matrix"
                values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0"
                result="onlyG"
              />
              {/* Blue channel */}
              <feDisplacementMap
                in={baseSource}
                in2="dispMap"
                scale={Math.max(0, preset.displacementScale - preset.chromaticSpread)}
                xChannelSelector="R"
                yChannelSelector="G"
                result="dispB"
              />
              <feColorMatrix
                in="dispB"
                type="matrix"
                values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0"
                result="onlyB"
              />
              {/* Exact linear R + G + B recombination + micro 0.28px anti-aliasing pass for silky smooth refracted edges */}
              <feComposite in="onlyR" in2="onlyG" operator="arithmetic" k1="0" k2="1" k3="1" k4="0" result="rg" />
              <feComposite in="rg" in2="onlyB" operator="arithmetic" k1="0" k2="1" k3="1" k4="0" result="recombined" />
              <feGaussianBlur in="recombined" stdDeviation={preset.isClearLens ? 0.28 : 0.15} />
            </filter>
          </defs>
        </svg>
      )}

      {/* Refracting liquid glass backdrop layer */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          borderRadius: `${effectiveRadius}px`,
          background: tintBackground,
          backdropFilter,
          WebkitBackdropFilter: backdropFilter,
          pointerEvents: 'none',
          overflow: 'hidden',
        }}
      />

      {/* Crisp Glasmio HighlightStyleKt specular arcs & 3D meniscus thickness contour */}
      {fresnelUrl && (
        <img
          src={fresnelUrl}
          alt=""
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            borderRadius: `${effectiveRadius}px`,
            pointerEvents: 'none',
            zIndex: 3,
          }}
        />
      )}

      {/* Content layer */}
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {children}
      </div>
    </div>
  );
};
