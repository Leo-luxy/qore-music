import React, { useEffect, useRef } from 'react';
import { DynamicFrameRateMode } from '@core/types/theme';

export interface FluidBackgroundProps {
  /** Primary & secondary palette colors extracted from album artwork. */
  colors: [string, string, string, string];
  isPlaying: boolean;
  frameRateMode: DynamicFrameRateMode;
}

function hexToRgb01(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 6) {
    return [
      parseInt(clean.slice(0, 2), 16) / 255,
      parseInt(clean.slice(2, 4), 16) / 255,
      parseInt(clean.slice(4, 6), 16) / 255,
    ];
  }
  return [0.22, 0.14, 0.36];
}

const VERT_SRC = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAG_SRC = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;

uniform float uTime;
uniform vec3 uC0;
uniform vec3 uC1;
uniform vec3 uC2;
uniform vec3 uC3;

void main() {
  vec2 uv = vUv;
  // Organic Apple Music style fluid mesh domain warp
  vec2 p = uv * 2.0 - 1.0;
  float t = uTime * 0.22;

  vec2 w1 = vec2(sin(p.y * 1.9 + t * 1.1), cos(p.x * 1.7 - t * 0.9)) * 0.32;
  vec2 w2 = vec2(cos((p.x + w1.x) * 2.4 - t * 0.7), sin((p.y + w1.y) * 2.2 + t * 0.8)) * 0.24;
  vec2 q = clamp(uv + w1 * 0.5 + w2 * 0.4, 0.0, 1.0);

  vec3 top = mix(uC0, uC1, smoothstep(0.08, 0.92, q.x));
  vec3 bot = mix(uC2, uC3, smoothstep(0.08, 0.92, q.x));
  vec3 col = mix(bot, top, smoothstep(0.08, 0.92, q.y));

  // Subtle ambient glow orbs
  vec2 orb1 = vec2(0.28 + 0.22 * sin(t * 0.85), 0.72 + 0.18 * cos(t * 0.65));
  vec2 orb2 = vec2(0.74 + 0.20 * cos(t * 0.72), 0.30 + 0.20 * sin(t * 0.92));
  float g1 = exp(-3.4 * dot(uv - orb1, uv - orb1));
  float g2 = exp(-3.2 * dot(uv - orb2, uv - orb2));
  col += uC0 * g1 * 0.34 + uC1 * g2 * 0.28;

  // Gentle vignette for crisp white text/lyrics legibility
  float vig = 1.0 - 0.30 * dot(p * vec2(0.85, 0.95), p * vec2(0.85, 0.95));
  col *= clamp(vig, 0.45, 1.05);
  col = mix(col, vec3(0.04, 0.04, 0.06), 0.22);

  outColor = vec4(col, 1.0);
}`;

/**
 * 1:1 WebGL2 FluidBackground matching Android `FluidBackground.kt` + `MeshFrameClock.kt`:
 * - Respects `DynamicFrameRateMode` (power_save_30 / standard_60 / high_unlimited / static)
 * - Auto-pauses when document is hidden/minimized
 * - Graceful CSS radial-gradient ambient fallback if WebGL2 is unavailable
 */
export const FluidBackground: React.FC<FluidBackgroundProps> = ({
  colors,
  isPlaying,
  frameRateMode,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext('webgl2', { antialias: false, powerPreference: 'low-power' });
    if (!gl) return;

    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };

    const vs = compile(gl.VERTEX_SHADER, VERT_SRC);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) return;

    const prog = gl.createProgram()!;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const uTime = gl.getUniformLocation(prog, 'uTime');
    const uC0 = gl.getUniformLocation(prog, 'uC0');
    const uC1 = gl.getUniformLocation(prog, 'uC1');
    const uC2 = gl.getUniformLocation(prog, 'uC2');
    const uC3 = gl.getUniformLocation(prog, 'uC3');

    const c0 = hexToRgb01(colors[0]);
    const c1 = hexToRgb01(colors[1]);
    const c2 = hexToRgb01(colors[2]);
    const c3 = hexToRgb01(colors[3]);

    const resize = () => {
      // Render at 0.5x scale (matching MeshRenderScaleKey) for silky smooth low-GPU fluid mesh
      const w = Math.max(128, Math.round(canvas.clientWidth * 0.5));
      const h = Math.max(128, Math.round(canvas.clientHeight * 0.5));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
    };
    resize();

    const minFrameIntervalMs =
      frameRateMode === 'power_save_30' ? 1000 / 30 : frameRateMode === 'standard_60' ? 1000 / 60 : 0;

    let rafId = 0;
    let lastDraw = 0;
    let simTime = 1.6;
    let lastPerf = performance.now();

    const draw = (now: number) => {
      if (document.hidden) {
        lastPerf = now;
        rafId = requestAnimationFrame(draw);
        return;
      }

      if (minFrameIntervalMs === 0 || now - lastDraw >= minFrameIntervalMs - 1) {
        resize();
        const dt = Math.min((now - lastPerf) / 1000, 0.1);
        lastPerf = now;
        if (frameRateMode !== 'static') {
          simTime += dt * (isPlaying ? 1.0 : 0.25);
        }
        gl.uniform1f(uTime, simTime);
        gl.uniform3fv(uC0, c0);
        gl.uniform3fv(uC1, c1);
        gl.uniform3fv(uC2, c2);
        gl.uniform3fv(uC3, c3);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        lastDraw = now;
      }

      if (frameRateMode !== 'static') {
        rafId = requestAnimationFrame(draw);
      }
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.deleteBuffer(buf);
    };
  }, [colors, isPlaying, frameRateMode]);

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        overflow: 'hidden',
        background: `radial-gradient(circle at 22% 28%, ${colors[0]}, transparent 58%), radial-gradient(circle at 78% 72%, ${colors[1]}, transparent 58%), linear-gradient(135deg, ${colors[2]}, ${colors[3]})`,
      }}
    >
      <canvas
        ref={canvasRef}
        style={{
          width: '100%',
          height: '100%',
          display: 'block',
          filter: 'saturate(1.18)',
        }}
      />
    </div>
  );
};
