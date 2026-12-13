import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { Track } from '@core/types/media';

const AUDIO_EXTENSIONS = new Set(['.mp3', '.flac', '.m4a', '.wav', '.ogg', '.aac', '.opus']);

interface ParsedTags {
  title?: string;
  artist?: string;
  album?: string;
  coverDataUrl?: string;
}

function decodeId3Text(buf: Buffer): string {
  if (buf.length === 0) return '';
  const encoding = buf[0];
  const payload = buf.subarray(1);
  let text = '';
  if (encoding === 0) {
    text = payload.toString('latin1');
  } else if (encoding === 1 || encoding === 2) {
    // UTF-16
    if (payload.length >= 2 && payload[0] === 0xfe && payload[1] === 0xff) {
      const swapped = Buffer.alloc(payload.length - 2);
      for (let i = 2; i + 1 < payload.length; i += 2) {
        swapped[i - 2] = payload[i + 1];
        swapped[i - 1] = payload[i];
      }
      text = swapped.toString('utf16le');
    } else if (payload.length >= 2 && payload[0] === 0xff && payload[1] === 0xfe) {
      text = payload.subarray(2).toString('utf16le');
    } else {
      text = payload.toString('utf16le');
    }
  } else {
    text = payload.toString('utf8');
  }
  return text.replace(/\0+$/g, '').trim();
}

function parseId3v2(buf: Buffer): ParsedTags {
  const tags: ParsedTags = {};
  if (buf.length < 10 || buf.subarray(0, 3).toString('ascii') !== 'ID3') return tags;
  const version = buf[3];
  const size =
    ((buf[6] & 0x7f) << 21) | ((buf[7] & 0x7f) << 14) | ((buf[8] & 0x7f) << 7) | (buf[9] & 0x7f);
  let offset = 10;
  const end = Math.min(buf.length, 10 + size);

  while (offset + 10 <= end) {
    const frameId = buf.subarray(offset, offset + 4).toString('ascii');
    if (!/^[A-Z0-9]{4}$/.test(frameId)) break;
    const frameSize =
      version === 4
        ? ((buf[offset + 4] & 0x7f) << 21) |
          ((buf[offset + 5] & 0x7f) << 14) |
          ((buf[offset + 6] & 0x7f) << 7) |
          (buf[offset + 7] & 0x7f)
        : buf.readUInt32BE(offset + 4);
    offset += 10;
    if (frameSize <= 0 || offset + frameSize > end) break;
    const frameData = buf.subarray(offset, offset + frameSize);
    offset += frameSize;

    if (frameId === 'TIT2') tags.title = decodeId3Text(frameData);
    else if (frameId === 'TPE1') tags.artist = decodeId3Text(frameData);
    else if (frameId === 'TALB') tags.album = decodeId3Text(frameData);
    else if (frameId === 'APIC' && !tags.coverDataUrl) {
      const mimeEnd = frameData.indexOf(0, 1);
      if (mimeEnd > 1) {
        const mime = frameData.subarray(1, mimeEnd).toString('ascii') || 'image/jpeg';
        const enc = frameData[0];
        let descEnd = mimeEnd + 2;
        if (enc === 1 || enc === 2) {
          while (descEnd + 1 < frameData.length && !(frameData[descEnd] === 0 && frameData[descEnd + 1] === 0)) {
            descEnd += 2;
          }
          descEnd += 2;
        } else {
          const z = frameData.indexOf(0, descEnd);
          descEnd = z >= 0 ? z + 1 : descEnd;
        }
        if (descEnd < frameData.length) {
          tags.coverDataUrl = `data:${mime};base64,${frameData.subarray(descEnd).toString('base64')}`;
        }
      }
    }
  }
  return tags;
}

function parseFlacTags(buf: Buffer): ParsedTags {
  const tags: ParsedTags = {};
  if (buf.length < 8 || buf.subarray(0, 4).toString('ascii') !== 'fLaC') return tags;
  let offset = 4;
  while (offset + 4 <= buf.length) {
    const header = buf[offset];
    const isLast = (header & 0x80) !== 0;
    const blockType = header & 0x7f;
    const blockLen = (buf[offset + 1] << 16) | (buf[offset + 2] << 8) | buf[offset + 3];
    offset += 4;
    if (offset + blockLen > buf.length) break;
    const block = buf.subarray(offset, offset + blockLen);
    offset += blockLen;

    if (blockType === 4 && block.length >= 8) {
      // VORBIS_COMMENT
      let p = 0;
      const vendorLen = block.readUInt32LE(p);
      p += 4 + vendorLen;
      if (p + 4 <= block.length) {
        const count = block.readUInt32LE(p);
        p += 4;
        for (let i = 0; i < count && p + 4 <= block.length; i++) {
          const len = block.readUInt32LE(p);
          p += 4;
          const entry = block.subarray(p, p + len).toString('utf8');
          p += len;
          const eq = entry.indexOf('=');
          if (eq > 0) {
            const key = entry.slice(0, eq).toUpperCase();
            const val = entry.slice(eq + 1).trim();
            if (key === 'TITLE') tags.title = val;
            else if (key === 'ARTIST') tags.artist = val;
            else if (key === 'ALBUM') tags.album = val;
          }
        }
      }
    } else if (blockType === 6 && !tags.coverDataUrl && block.length > 32) {
      // PICTURE
      let p = 4;
      const mimeLen = block.readUInt32BE(p);
      p += 4;
      const mime = block.subarray(p, p + mimeLen).toString('ascii') || 'image/jpeg';
      p += mimeLen;
      const descLen = block.readUInt32BE(p);
      p += 4 + descLen + 16;
      if (p + 4 <= block.length) {
        const picLen = block.readUInt32BE(p);
        p += 4;
        if (p + picLen <= block.length) {
          tags.coverDataUrl = `data:${mime};base64,${block.subarray(p, p + picLen).toString('base64')}`;
        }
      }
    }
    if (isLast) break;
  }
  return tags;
}

function readAudioTags(filePath: string): ParsedTags {
  try {
    const fd = fs.openSync(filePath, 'r');
    const head = Buffer.alloc(256 * 1024);
    const bytesRead = fs.readSync(fd, head, 0, head.length, 0);
    fs.closeSync(fd);
    const slice = head.subarray(0, bytesRead);
    const ext = path.extname(filePath).toLowerCase();
    if (ext === '.flac') return parseFlacTags(slice);
    return parseId3v2(slice);
  } catch {
    return {};
  }
}

export function scanLocalDirectories(directories: string[]): Track[] {
  const results: Track[] = [];
  const seen = new Set<string>();

  const walk = (dir: string) => {
    if (!fs.existsSync(dir)) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        if (!AUDIO_EXTENSIONS.has(ext) || seen.has(fullPath)) continue;
        seen.add(fullPath);
        const tags = readAudioTags(fullPath);
        const baseName = path.basename(entry.name, ext);
        const id = 'local:' + crypto.createHash('md5').update(fullPath).digest('hex').slice(0, 12);
        const quality = ext === '.flac' || ext === '.wav' ? 'sq_flac' : 'hq_320';
        results.push({
          id,
          providerId: 'local',
          title: tags.title || baseName,
          artists: [{ id: 'local-artist:' + (tags.artist || 'unknown'), name: tags.artist || '未知歌手' }],
          album: { id: 'local-album:' + (tags.album || 'unknown'), title: tags.album || '本地音乐' },
          durationMs: 0,
          coverUrl: tags.coverDataUrl || '',
          quality,
          availableQualities: [quality],
          localPath: fullPath,
        });
      }
    }
  };

  for (const dir of directories) walk(dir);
  return results;
}
