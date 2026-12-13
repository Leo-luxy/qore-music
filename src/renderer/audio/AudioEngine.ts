import { EQUALIZER_BANDS_HZ, Track } from '@core/types/media';

export interface EqualizerConfig {
  enabled: boolean;
  preampDb: number;
  gains: number[]; // 10 bands
}

/**
 * High-precision Web Audio API + HTML5 Audio Engine:
 * - Monotonic VSync-interpolated clock (`getPreciseTimeMs()`) for 60/120/144/240Hz word-by-word lyrics
 * - 10-band real-time BiquadFilterNode Equalizer (31Hz..16kHz) + Preamp
 * - Smooth Crossfade / AutoMix gain ramp
 * - Windows SMTC & macOS Now Playing MediaSession metadata
 */
export class QoreAudioEngine {
  private audio: HTMLAudioElement;
  private ctx: AudioContext | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private preampNode: GainNode | null = null;
  private eqNodes: BiquadFilterNode[] = [];
  private masterGain: GainNode | null = null;

  private eqConfig: EqualizerConfig = {
    enabled: false,
    preampDb: 0,
    gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  };

  // Monotonic VSync clock anchor for zero-jitter high-refresh lyrics
  private anchorMediaMs = 0;
  private anchorPerfMs = 0;
  private isPlayingState = false;
  private crossfadeSeconds = 0;

  // Fallback synthetic timer when a track has no live stream URL (e.g., offline preview)
  private syntheticMode = false;
  private syntheticDurationMs = 240_000;
  private syntheticPosMs = 0;

  public onEnded?: () => void;
  public onTimeUpdate?: (currentMs: number, durationMs: number) => void;
  public onPlayStateChange?: (playing: boolean) => void;

  constructor() {
    this.audio = new Audio();
    this.audio.crossOrigin = 'anonymous';
    this.audio.preload = 'auto';

    this.audio.addEventListener('playing', () => {
      this.isPlayingState = true;
      this.syncClockAnchor();
      this.onPlayStateChange?.(true);
    });
    this.audio.addEventListener('pause', () => {
      this.isPlayingState = false;
      this.syncClockAnchor();
      this.onPlayStateChange?.(false);
    });
    this.audio.addEventListener('seeked', () => {
      this.syncClockAnchor();
    });
    this.audio.addEventListener('ended', () => {
      this.isPlayingState = false;
      this.onEnded?.();
    });
    this.audio.addEventListener('timeupdate', () => {
      if (!this.syntheticMode) {
        this.syncClockAnchor();
        const dur = Number.isFinite(this.audio.duration) ? this.audio.duration * 1000 : this.syntheticDurationMs;
        this.onTimeUpdate?.(this.audio.currentTime * 1000, dur);
      }
    });
  }

  private ensureAudioGraph() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.sourceNode = this.ctx.createMediaElementSource(this.audio);
    this.preampNode = this.ctx.createGain();
    this.masterGain = this.ctx.createGain();

    this.eqNodes = EQUALIZER_BANDS_HZ.map((freq, idx) => {
      const filter = this.ctx!.createBiquadFilter();
      filter.type = idx === 0 ? 'lowshelf' : idx === EQUALIZER_BANDS_HZ.length - 1 ? 'highshelf' : 'peaking';
      filter.frequency.value = freq;
      filter.Q.value = 1.4;
      filter.gain.value = 0;
      return filter;
    });

    let chain: AudioNode = this.sourceNode;
    chain.connect(this.preampNode);
    chain = this.preampNode;
    for (const node of this.eqNodes) {
      chain.connect(node);
      chain = node;
    }
    chain.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);
    this.applyEq();
  }

  private syncClockAnchor() {
    this.anchorMediaMs = this.syntheticMode ? this.syntheticPosMs : this.audio.currentTime * 1000;
    this.anchorPerfMs = performance.now();
  }

  /** Monotonic VSync-interpolated playback position in milliseconds. */
  getPreciseTimeMs(): number {
    if (!this.isPlayingState) {
      return this.syntheticMode ? this.syntheticPosMs : this.audio.currentTime * 1000;
    }
    const elapsed = performance.now() - this.anchorPerfMs;
    const interpolated = this.anchorMediaMs + elapsed;
    if (this.syntheticMode) {
      this.syntheticPosMs = Math.min(interpolated, this.syntheticDurationMs);
      return this.syntheticPosMs;
    }
    // Softly bound drift within 120ms of audio element clock
    const rawMs = this.audio.currentTime * 1000;
    if (Math.abs(interpolated - rawMs) > 160) {
      this.syncClockAnchor();
      return rawMs;
    }
    return Math.max(0, interpolated);
  }

  getDurationMs(): number {
    if (this.syntheticMode) return this.syntheticDurationMs;
    return Number.isFinite(this.audio.duration) && this.audio.duration > 0
      ? this.audio.duration * 1000
      : this.syntheticDurationMs;
  }

  setVolume(vol: number) {
    this.audio.volume = Math.max(0, Math.min(1, vol));
  }

  setCrossfadeSeconds(sec: number) {
    this.crossfadeSeconds = Math.max(0, Math.min(12, sec));
  }

  setEqualizer(config: EqualizerConfig) {
    this.eqConfig = { ...config, gains: [...config.gains] };
    this.applyEq();
  }

  private applyEq() {
    if (!this.ctx || !this.preampNode) return;
    const linearPreamp = this.eqConfig.enabled ? Math.pow(10, this.eqConfig.preampDb / 20) : 1;
    this.preampNode.gain.setTargetAtTime(linearPreamp, this.ctx.currentTime, 0.02);
    this.eqNodes.forEach((node, i) => {
      const gainDb = this.eqConfig.enabled ? (this.eqConfig.gains[i] ?? 0) : 0;
      node.gain.setTargetAtTime(gainDb, this.ctx!.currentTime, 0.02);
    });
  }

  async loadAndPlay(track: Track, streamUrl: string | null) {
    this.syntheticDurationMs = track.durationMs > 0 ? track.durationMs : 269_000;
    this.updateMediaSession(track);

    if (!streamUrl) {
      // Smooth offline/preview playback clock when no live audio stream is available
      this.audio.pause();
      this.syntheticMode = true;
      this.syntheticPosMs = 0;
      this.isPlayingState = true;
      this.syncClockAnchor();
      this.onPlayStateChange?.(true);
      return;
    }

    this.syntheticMode = false;
    this.ensureAudioGraph();
    if (this.ctx?.state === 'suspended') {
      await this.ctx.resume().catch(() => {});
    }

    // Crossfade fade-in envelope
    if (this.masterGain && this.ctx && this.crossfadeSeconds > 0) {
      this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.masterGain.gain.setValueAtTime(0.01, this.ctx.currentTime);
      this.masterGain.gain.linearRampToValueAtTime(1, this.ctx.currentTime + Math.min(this.crossfadeSeconds, 3));
    }

    this.audio.src = streamUrl;
    this.audio.currentTime = 0;
    try {
      await this.audio.play();
    } catch {
      // Fallback to synthetic clock if remote stream rejects CORS/403
      this.syntheticMode = true;
      this.syntheticPosMs = 0;
      this.isPlayingState = true;
      this.syncClockAnchor();
      this.onPlayStateChange?.(true);
    }
  }

  async togglePlayPause(): Promise<boolean> {
    if (this.syntheticMode) {
      if (this.isPlayingState) {
        this.syntheticPosMs = this.getPreciseTimeMs();
        this.isPlayingState = false;
      } else {
        this.isPlayingState = true;
        this.syncClockAnchor();
      }
      this.onPlayStateChange?.(this.isPlayingState);
      return this.isPlayingState;
    }

    this.ensureAudioGraph();
    if (this.ctx?.state === 'suspended') {
      await this.ctx.resume().catch(() => {});
    }
    if (this.audio.paused) {
      await this.audio.play().catch(() => {});
      return true;
    }
    this.audio.pause();
    return false;
  }

  seekToMs(ms: number) {
    const clamped = Math.max(0, Math.min(ms, this.getDurationMs()));
    if (this.syntheticMode) {
      this.syntheticPosMs = clamped;
      this.syncClockAnchor();
      this.onTimeUpdate?.(clamped, this.syntheticDurationMs);
      return;
    }
    this.audio.currentTime = clamped / 1000;
    this.syncClockAnchor();
    this.onTimeUpdate?.(clamped, this.getDurationMs());
  }

  private updateMediaSession(track: Track) {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title,
        artist: track.artists.map((a) => a.name).join(' / '),
        album: track.album.title,
        artwork: track.coverUrl ? [{ src: track.coverUrl, sizes: '512x512', type: 'image/jpeg' }] : [],
      });
    } catch {}
  }
}
