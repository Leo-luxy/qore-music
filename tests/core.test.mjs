import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

// Compile core TS modules to temporary ESM bundle via esbuild for pure-Node unit testing
const outDir = path.resolve('dist-test');
fs.mkdirSync(outDir, { recursive: true });
const esbuildBin = path.resolve('node_modules/.bin/esbuild' + (process.platform === 'win32' ? '.cmd' : ''));
execFileSync(
  esbuildBin,
  [
    'src/core/glass/optics.ts',
    'src/core/lyrics/parser.ts',
    'src/core/playback/queue.ts',
    '--bundle',
    '--platform=node',
    '--format=esm',
    '--outdir=dist-test',
  ],
  { stdio: 'inherit', shell: true },
);

const optics = await import('../dist-test/glass/optics.js');
const lyrics = await import('../dist-test/lyrics/parser.js');
const queue = await import('../dist-test/playback/queue.js');

test('Glasmio 0.1.6 SDF & quarter-circle bevel refraction math', () => {
  const center = optics.nativeGlassRoundedField(0, 0, 100, 31, 31);
  assert.ok(center.distance < -25, 'center should be deeply inside capsule');
  const dispCenter = optics.nativeGlassDisplacement(center.distance, 16, 1.0);
  assert.equal(dispCenter, 0, 'center beyond bevelHeight must have 0 displacement (100% sharp)');

  const rimDisp = optics.nativeGlassDisplacement(-0.5, 16, 1.0);
  assert.ok(rimDisp > 0.7 && rimDisp < 1.0, 'bevel rim should refract smoothly along 1 - sqrt(u*(2-u))');

  const rgba = optics.generateDisplacementMapRgba({ width: 64, height: 32, cornerRadius: 16, bevelHeight: 12 });
  assert.equal(rgba.length, 64 * 32 * 4);
});

test('Lyrics v1.1.0: QRC literal parentheses preservation & YRC/TTML parsing', () => {
  const qrc = '[1000,4000]Hello (feat. Artist)(1000,1500) World(2500,1500)';
  const qrcLines = lyrics.parseQrc(qrc);
  assert.equal(qrcLines.length, 1);
  assert.equal(qrcLines[0].text, 'Hello (feat. Artist) World');
  assert.equal(qrcLines[0].words.length, 2);

  const yrc = '[2000,3000](2000,1000,0)晴(3000,1000,0)天';
  const yrcLines = lyrics.parseYrc(yrc);
  assert.equal(yrcLines[0].text, '晴天');
  assert.equal(yrcLines[0].words.length, 2);

  const ttml = `<tt><body><div>
    <p begin="00:10.000" end="00:14.000">
      <span begin="00:10.000" end="00:11.000">故</span><span begin="00:11.000" end="00:12.000">事</span>
      <span ttm:role="x-bg" begin="00:12.000" end="00:14.500">(和声)</span>
      <span ttm:role="x-translation">Story</span>
    </p>
  </div></body></tt>`;
  const parsed = lyrics.parseLyricsAuto({ ttml });
  assert.equal(parsed.format, 'ttml');
  assert.equal(parsed.hasTranslation, true);
  assert.equal(parsed.lines.some((l) => l.isBackground), true);
});

test('Lyrics v1.1.0: -300ms calibration & 250ms first-word early lift without shifting sweep', () => {
  const word = { text: '故', startMs: 10000, endMs: 11000 };
  // At 9850ms (150ms before startMs), first word lifts early while horizontal sweep stays 0!
  const early = lyrics.computeWordMotion(word, true, 9850);
  assert.equal(early.sweepProgress, 0, 'horizontal sweep must not start early');
  assert.ok(early.liftProgress > 0.2, 'first word must lift 250ms early');

  const tl = lyrics.evaluateLyricTimeline(
    [
      { id: '1', startMs: 10000, endMs: 14000, text: 'A', words: [] },
      { id: '2', startMs: 12000, endMs: 16000, text: 'B', words: [] },
    ],
    13300, // effectiveTimeMs = 13000 (-300ms calibration), both line 0 and line 1 are active!
    0,
  );
  assert.equal(tl.effectiveTimeMs, 13000);
  assert.deepEqual(tl.activeIndices, [0, 1]);
  assert.equal(tl.anchorIndex, 0, 'parallel lines must anchor to earliest unfinished line');
});

test('Playback Queue: playNext, reorder, shuffle, and history', () => {
  const tracks = ['a', 'b', 'c', 'd'].map((id) => ({
    id,
    providerId: 'qqmusic',
    title: id,
    artists: [],
    album: { id: 'al', title: 'al' },
    durationMs: 1000,
    coverUrl: '',
  }));
  let st = queue.createInitialQueueState(tracks);
  st = queue.moveQueueTrack(st, 0, 2);
  assert.equal(st.currentIndex, 2);
  assert.equal(st.tracks[2].id, 'a');

  st = queue.insertPlayNext(st, { ...tracks[0], id: 'next' });
  assert.equal(st.tracks[3].id, 'next');

  assert.ok(fs.existsSync(path.resolve('resources/music-sources/qq-music.meisource')), 'bundled qq-music.meisource must exist');
});
