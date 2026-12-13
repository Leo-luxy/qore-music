import fs from 'node:fs';
import path from 'node:path';
import { app } from 'electron';
import type { AudioQuality, DownloadTask, Track } from '@core/types/media';

export class DownloadManager {
  private tasks: DownloadTask[] = [];
  private downloadDir: string;
  private metaPath: string;

  constructor(userDataDir?: string) {
    const base = userDataDir ?? app.getPath('userData');
    this.downloadDir = path.join(app.getPath('music'), 'Qore Music Downloads');
    this.metaPath = path.join(base, 'downloads.json');
    if (fs.existsSync(this.metaPath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(this.metaPath, 'utf8'));
        if (parsed.downloadDir) this.downloadDir = parsed.downloadDir;
        if (Array.isArray(parsed.tasks)) this.tasks = parsed.tasks;
      } catch {}
    }
  }

  getDirectory() {
    return this.downloadDir;
  }

  setDirectory(dir: string) {
    this.downloadDir = dir;
    this.persist();
  }

  listTasks(): DownloadTask[] {
    return this.tasks;
  }

  private persist() {
    fs.mkdirSync(path.dirname(this.metaPath), { recursive: true });
    fs.writeFileSync(
      this.metaPath,
      JSON.stringify({ downloadDir: this.downloadDir, tasks: this.tasks }, null, 2),
      'utf8',
    );
  }

  async downloadTrack(track: Track, url: string, quality: AudioQuality): Promise<DownloadTask> {
    fs.mkdirSync(this.downloadDir, { recursive: true });
    const safeName = `${track.title} - ${track.artists.map((a) => a.name).join(',')}`
      .replace(/[\\/:*?"<>|]/g, '_')
      .slice(0, 120);
    const ext = quality === 'sq_flac' || quality === 'hires' ? '.flac' : '.mp3';
    const destPath = path.join(this.downloadDir, safeName + ext);

    const task: DownloadTask = {
      id: `dl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      track,
      quality,
      status: 'downloading',
      progress: 0,
      filePath: destPath,
      createdAt: Date.now(),
    };
    this.tasks = [task, ...this.tasks];
    this.persist();

    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      fs.writeFileSync(destPath, buf);
      task.status = 'completed';
      task.progress = 1;
    } catch (err) {
      task.status = 'failed';
      task.error = String(err);
    }
    this.persist();
    return task;
  }

  removeTask(id: string) {
    this.tasks = this.tasks.filter((t) => t.id !== id);
    this.persist();
  }
}
