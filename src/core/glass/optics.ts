/**
 * Pure TypeScript 1:1 port of Glasmio 0.1.6 optical shaders:
 * - GlassSdfKt (continuous superellipse rounded-rect SDF & analytical normal)
 * - NativeGlassRefractionKt + LensKt (quarter-circle bevel refraction `1 - sqrt(u*(2-u))`)
 * - HighlightStyleKt (`nativeCasdfHighlightCoverage`) + NativeGlassEdgesKt (`nativeGlassRingCoverage`)
 *
 * Zero DOM / Node dependencies — operates purely on typed arrays and scalar math.
 */

export interface SdfSample {
  /** Signed distance in px (< 0 inside shape, 0 on boundary, > 0 outside). */
  distance: number;
  /** Outward unit normal X. */
  nx: number;
  /** Outward unit normal Y. */
  ny: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function safeNormal(vx: number, vy: number): [number, number] {
  const len = Math.max(Math.hypot(vx, vy), 1e-6);
  return [vx / len, vy / len];
}

/**
 * Exact port of `GlassSdfKt.nativeGlassRoundedField`.
 */
export function nativeGlassRoundedField(
  px: number,
  py: number,
  halfExtentX: number,
  halfExtentY: number,
  radius: number,
  normalMix = 0,
): SdfSample {
  const r = Math.max(Math.min(radius, halfExtentX, halfExtentY), 0.001);
  const expandedRadius = r * 1.5286649465560913;

  const curvX = clamp(2.8915570351735034 - (1.4457785175867517 * (halfExtentX * 2.0)) / expandedRadius, 0, 1);
  const curvY = clamp(2.8915570351735034 - (1.4457785175867517 * (halfExtentY * 2.0)) / expandedRadius, 0, 1);
  const baseRadius = mix(expandedRadius, r, Math.max(curvX, curvY));

  const edgeX = Math.abs(px) - halfExtentX;
  const edgeY = Math.abs(py) - halfExtentY;
  const circleX = edgeX + baseRadius;
  const circleY = edgeY + baseRadius;
  const interior = Math.min(Math.max(circleX, circleY), 0);

  const zx = Math.max((edgeX + expandedRadius) / expandedRadius, 0);
  const zy = Math.max((edgeY + expandedRadius) / expandedRadius, 0);
  const largest = Math.max(zx, zy);
  const t = largest > 0 ? clamp(Math.min(zx, zy) / largest, 0, 1) : 0;
  const d = Math.hypot(zx, zy);

  const poly = ((((-0.926054 * t + 3.15601) * t - 3.64122) * t + 1.26803) * t + 0.268531) * t * t;
  const raw = d + 1.0 - 1.0 / (1.0 - poly * clamp(d, 0, 1));
  const altX = Math.max(1.5286649465560913 * zx - 0.528665, 0);
  const altY = Math.max(1.5286649465560913 * zy - 0.528665, 0);
  const alternate = 0.3458344340324402 + 0.6541655659675598 * Math.hypot(altX, altY);
  const weight = clamp((zy > zx ? 1.0 : -1.0) * (t - 1.0) + 0.5, 0, 1);
  const corrected = mix(mix(raw, alternate, curvX), mix(raw, alternate, curvY), weight);
  const distance = interior + expandedRadius * (corrected - 1.0);

  let [posNx, posNy] = safeNormal(Math.max(circleX, 0), Math.max(circleY, 0));
  if (posNx + posNy <= 0) {
    posNx = circleX > circleY ? 1 : 0;
    posNy = circleX > circleY ? 0 : 1;
  }
  let nx = posNx * (px < 0 ? -1 : 1);
  let ny = posNy * (py < 0 ? -1 : 1);

  if (normalMix > 0) {
    const [ovalX, ovalY] = safeNormal(px, (py * halfExtentX) / Math.max(halfExtentY, 1e-6));
    [nx, ny] = safeNormal(mix(nx, ovalX, normalMix), mix(ny, ovalY, normalMix));
  }

  return { distance, nx, ny };
}

/**
 * Exact port of `NativeGlassRefractionKt.nativeGlassDisplacement`.
 * Quarter-circle bevel lens refraction profile: `signedAmount * (1 - sqrt(u * (2 - u)))`.
 */
export function nativeGlassDisplacement(
  signedDistance: number,
  bevelHeight: number,
  signedAmount: number,
): number {
  const inverseHeight = 1.0 / Math.max(bevelHeight, 1e-6);
  const u = clamp(-signedDistance * inverseHeight, 0, 1);
  return signedAmount * (1.0 - clamp(Math.sqrt(u * (2.0 - u)), 0, 1));
}

export function nativeGaussianTail(value: number): number {
  const x = clamp(value, -2.0, 2.0);
  const q = x * x;
  return (((0.00295448 * q - 0.0344543) * q + 0.168213) * q - 0.560546) * x + 0.5;
}

export function nativeHighlightStrip(depth: number, height: number, curvature: number, aa: number): number {
  const u = clamp(depth / Math.max(height, 1e-6), 0, 1);
  const profile = mix(u < 1.0 ? 1.0 : 0.0, 1.0 - u, curvature);
  return profile * clamp(depth / aa + 0.5, 0, 1) * clamp((height - depth) / aa + 0.5, 0, 1);
}

export function nativeHighlightAngular(alignment: number, threshold: number): number {
  return clamp((alignment - threshold) / Math.max(1.0 - threshold, 1e-6), 0, 1);
}

export function nativeHighlightBias(coverage: number, bias: number): number {
  return coverage / Math.max(1.0 + bias * (1.0 - coverage), 1e-6);
}

export interface DisplacementMapOptions {
  width: number;
  height: number;
  cornerRadius: number;
  bevelHeight: number;
  refractionStrength?: number;
  /** Subtle convex center magnification for lifted droplet lens. */
  centerLensFactor?: number;
  /** Outer meniscus counter-refraction width (matches LensKt outerHeight/outerAmount). */
  outerRimWidth?: number;
}

/**
 * Generates an RGBA pixel buffer for SVG `<feDisplacementMap>` matching `LensKt.main`:
 * - Inner bevel bends backdrop pixels strongly inward (`-normal * (1 - sqrt(u*(2-u)))`)
 * - Outer 2-3px meniscus optionally wraps outward like a real thick glass droplet rim
 * - Center beyond bevelHeight stays 100% undistorted (0 displacement) or gently magnified
 */
export function generateDisplacementMapRgba(opts: DisplacementMapOptions): Uint8ClampedArray {
  const {
    width,
    height,
    cornerRadius,
    bevelHeight,
    refractionStrength = 1.0,
    centerLensFactor = 0.0,
    outerRimWidth = 0.0,
  } = opts;
  const data = new Uint8ClampedArray(width * height * 4);
  const halfW = width * 0.5;
  const halfH = height * 0.5;

  for (let y = 0; y < height; y++) {
    const py = y + 0.5 - halfH;
    for (let x = 0; x < width; x++) {
      const px = x + 0.5 - halfW;
      const idx = (y * width + x) * 4;
      const field = nativeGlassRoundedField(px, py, halfW, halfH, cornerRadius, 0.22);

      if (field.distance >= 0) {
        data[idx] = 128;
        data[idx + 1] = 128;
        data[idx + 2] = 0;
        data[idx + 3] = 255;
        continue;
      }

      const depth = -field.distance;
      let disp = nativeGlassDisplacement(field.distance, bevelHeight, refractionStrength);

      // Smooth Hermite transition for outer rim meniscus wrap (zero derivative kink / zero aliasing!)
      if (outerRimWidth > 0 && depth < outerRimWidth) {
        const t = clamp(1.0 - depth / outerRimWidth, 0, 1);
        const smoothT = t * t * (3.0 - 2.0 * t);
        disp = mix(disp, -refractionStrength * 0.36, smoothT * 0.55);
      }

      let dx = -field.nx * disp;
      let dy = -field.ny * disp;

      if (centerLensFactor > 0) {
        const nxCenter = px / Math.max(halfW, 1);
        const nyCenter = py / Math.max(halfH, 1);
        // Smooth radial falloff toward center so convex magnification has zero quantization steps
        const r2 = clamp(nxCenter * nxCenter + nyCenter * nyCenter, 0, 1);
        const smoothMag = centerLensFactor * (0.65 + 0.35 * r2);
        dx -= nxCenter * smoothMag;
        dy -= nyCenter * smoothMag;
      }

      data[idx] = Math.round(clamp(128 + dx * 127, 0, 255));
      data[idx + 1] = Math.round(clamp(128 + dy * 127, 0, 255));
      data[idx + 2] = Math.round(clamp(Math.abs(disp) * 255, 0, 255));
      data[idx + 3] = 255;
    }
  }
  return data;
}

export interface FresnelOverlayOptions {
  width: number;
  height: number;
  cornerRadius: number;
  isDark: boolean;
  isClearLens?: boolean;
  lightAngleRad?: number;
}

/**
 * Exact port of `HighlightStyleKt.nativeCasdfHighlightCoverage` + `NativeGlassEdgesKt.nativeGlassRingCoverage`:
 * - Pure crisp white key + counter-fill specular arcs (no fake neon tint!)
 * - Subtle 3D glass-thickness internal contour ring so clear droplets read with real liquid volume on white & dark surfaces
 */
export function generateFresnelOverlayRgba(opts: FresnelOverlayOptions): Uint8ClampedArray {
  const {
    width,
    height,
    cornerRadius,
    isDark,
    isClearLens = false,
    lightAngleRad = Math.PI * 0.25, // 45° iOS key light
  } = opts;
  const data = new Uint8ClampedArray(width * height * 4);
  const halfW = width * 0.5;
  const halfH = height * 0.5;
  const lx = Math.sin(lightAngleRad);
  const ly = -Math.cos(lightAngleRad);

  const directHeight = isClearLens ? 2.2 : 1.35;
  const spread = Math.cos(1.3962634); // 80deg exact HighlightStyleKt constant
  const diffuseSpread = Math.cos(1.3962634 * 0.65);

  for (let y = 0; y < height; y++) {
    const py = y + 0.5 - halfH;
    for (let x = 0; x < width; x++) {
      const px = x + 0.5 - halfW;
      const idx = (y * width + x) * 4;
      const field = nativeGlassRoundedField(px, py, halfW - 0.5, halfH - 0.5, cornerRadius, 0.05);
      const d = field.distance;
      if (d > 1.0) continue;

      const depth = -d;
      const aa = Math.max(Math.abs(field.nx) + Math.abs(field.ny), 0.75);

      // 1. Exact HighlightStyleKt nativeCasdfHighlightCoverage (pure white specular arcs)
      const alignment = field.nx * lx + field.ny * ly;
      const direct = nativeHighlightStrip(depth, directHeight, 0.72, aa);
      const diffuse = nativeHighlightStrip(depth, directHeight * (isClearLens ? 6.5 : 4.5), 1.0, aa);
      const key = direct * nativeHighlightAngular(alignment, spread);
      const fill = direct * nativeHighlightAngular(-alignment, spread) * 0.72;
      const diffKey = diffuse * nativeHighlightAngular(alignment, diffuseSpread);
      const diffFill = diffuse * nativeHighlightAngular(-alignment, diffuseSpread) * 0.65;
      const specCoverage = clamp(
        key + fill + nativeHighlightBias(diffKey, 11.3333) + nativeHighlightBias(diffFill, 11.3333),
        0,
        1,
      );

      // 2. Subtle outer hairline rim + 3D liquid meniscus dark contour band (gives crystal droplet real glass thickness on white!)
      const hairline = nativeHighlightStrip(depth, 1.15, 0.4, aa);
      const meniscusBand =
        isClearLens && depth > 1.2 && depth < 7.5
          ? Math.sin(((depth - 1.2) / 6.3) * Math.PI) * (isDark ? 0.14 : 0.11)
          : !isClearLens && depth > 0.8 && depth < 3.5
            ? Math.sin(((depth - 0.8) / 2.7) * Math.PI) * (isDark ? 0.08 : 0.045)
            : 0;

      // Subtle dark outer edge definition on light mode so crystal white glass never vanishes into white background
      const outerStroke = !isDark ? hairline * (isClearLens ? 0.16 : 0.09) : 0;

      const whiteAlpha = clamp(
        specCoverage * (isClearLens ? 0.95 : isDark ? 0.58 : 0.92) + hairline * (isDark ? 0.22 : 0.32),
        0,
        1,
      );
      const darkAlpha = clamp(meniscusBand + outerStroke, 0, 0.32);

      // Premultiply-free clean composite of white specular over dark meniscus contour
      const totalAlpha = whiteAlpha + darkAlpha * (1 - whiteAlpha);
      if (totalAlpha <= 0.002) continue;
      const rgbVal = Math.round((255 * whiteAlpha) / totalAlpha);

      data[idx] = rgbVal;
      data[idx + 1] = rgbVal;
      data[idx + 2] = rgbVal;
      data[idx + 3] = Math.round(totalAlpha * 255);
    }
  }
  return data;
}
