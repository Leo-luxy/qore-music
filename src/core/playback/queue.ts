/**
 * Pure TypeScript playback queue engine (non-repeating shuffle, playNext, drag reorder, history, FM).
 */
import { HistoryEntry, PlayMode, Track } from '../types/media';

export interface QueueState {
  tracks: Track[];
  currentIndex: number;
  playMode: PlayMode;
  shuffleOrder: number[];
  autoplay: boolean;
  privateFmMode: boolean;
  history: HistoryEntry[];
}

export function createInitialQueueState(initialTracks: Track[] = []): QueueState {
  return {
    tracks: initialTracks,
    currentIndex: initialTracks.length > 0 ? 0 : -1,
    playMode: 'list_loop',
    shuffleOrder: buildShuffleOrder(initialTracks.length, initialTracks.length > 0 ? 0 : -1),
    autoplay: true,
    privateFmMode: false,
    history: [],
  };
}

export function buildShuffleOrder(length: number, anchorIndex: number): number[] {
  const indices: number[] = [];
  for (let i = 0; i < length; i++) {
    if (i !== anchorIndex) indices.push(i);
  }
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  if (anchorIndex >= 0 && anchorIndex < length) {
    indices.unshift(anchorIndex);
  }
  return indices;
}

export function recordHistory(history: HistoryEntry[], track: Track, maxItems = 200): HistoryEntry[] {
  const filtered = history.filter((h) => !(h.track.id === track.id && h.track.providerId === track.providerId));
  return [{ track, playedAt: Date.now() }, ...filtered].slice(0, maxItems);
}

export function getNextIndex(state: QueueState, manual = false): number {
  const { tracks, currentIndex, playMode, shuffleOrder } = state;
  if (tracks.length === 0) return -1;
  if (!manual && playMode === 'single_loop') {
    return currentIndex >= 0 ? currentIndex : 0;
  }
  if (playMode === 'shuffle') {
    const order = shuffleOrder.length === tracks.length ? shuffleOrder : buildShuffleOrder(tracks.length, currentIndex);
    const pos = order.indexOf(currentIndex);
    const nextPos = (pos + 1) % order.length;
    return order[nextPos];
  }
  return (currentIndex + 1) % tracks.length;
}

export function getPreviousIndex(state: QueueState): number {
  const { tracks, currentIndex, playMode, shuffleOrder } = state;
  if (tracks.length === 0) return -1;
  if (playMode === 'shuffle') {
    const order = shuffleOrder.length === tracks.length ? shuffleOrder : buildShuffleOrder(tracks.length, currentIndex);
    const pos = order.indexOf(currentIndex);
    const prevPos = (pos - 1 + order.length) % order.length;
    return order[prevPos];
  }
  return (currentIndex - 1 + tracks.length) % tracks.length;
}

export function insertPlayNext(state: QueueState, track: Track): QueueState {
  const tracks = [...state.tracks];
  const insertPos = state.currentIndex >= 0 ? state.currentIndex + 1 : 0;
  tracks.splice(insertPos, 0, track);
  const currentIndex = state.currentIndex >= 0 ? state.currentIndex : 0;
  return {
    ...state,
    tracks,
    currentIndex,
    shuffleOrder: buildShuffleOrder(tracks.length, currentIndex),
  };
}

export function moveQueueTrack(state: QueueState, fromIndex: number, toIndex: number): QueueState {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= state.tracks.length ||
    toIndex >= state.tracks.length ||
    fromIndex === toIndex
  ) {
    return state;
  }
  const tracks = [...state.tracks];
  const [moved] = tracks.splice(fromIndex, 1);
  tracks.splice(toIndex, 0, moved);

  let currentIndex = state.currentIndex;
  if (fromIndex === currentIndex) {
    currentIndex = toIndex;
  } else if (fromIndex < currentIndex && toIndex >= currentIndex) {
    currentIndex -= 1;
  } else if (fromIndex > currentIndex && toIndex <= currentIndex) {
    currentIndex += 1;
  }

  return {
    ...state,
    tracks,
    currentIndex,
    shuffleOrder: buildShuffleOrder(tracks.length, currentIndex),
  };
}

export function removeQueueTrack(state: QueueState, index: number): QueueState {
  if (index < 0 || index >= state.tracks.length) return state;
  const tracks = state.tracks.filter((_, i) => i !== index);
  let currentIndex = state.currentIndex;
  if (tracks.length === 0) {
    currentIndex = -1;
  } else if (index < currentIndex) {
    currentIndex -= 1;
  } else if (index === currentIndex) {
    currentIndex = Math.min(currentIndex, tracks.length - 1);
  }
  return {
    ...state,
    tracks,
    currentIndex,
    shuffleOrder: buildShuffleOrder(tracks.length, currentIndex),
  };
}
