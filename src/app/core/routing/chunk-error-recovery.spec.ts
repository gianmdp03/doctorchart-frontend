import { NavigationError } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { clearChunkRetryFlag, isChunkLoadError, recoverFromChunkNavigationError } from './chunk-error-recovery';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() { return map.size; },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => [...map.keys()][index] ?? null,
    removeItem: (key: string) => { map.delete(key); },
    setItem: (key: string, value: string) => { map.set(key, value); },
  };
}

describe('chunk-error-recovery', () => {
  it('detects dynamic import and ChunkLoadError messages', () => {
    expect(isChunkLoadError(new Error('Failed to fetch dynamically imported module: /chunk-ABC.js'))).toBe(true);
    expect(isChunkLoadError(new Error('Importing a module script failed.'))).toBe(true);
    expect(isChunkLoadError(new Error('error loading dynamically imported module'))).toBe(true);
    const chunkErr = new Error('Loading chunk 5 failed');
    chunkErr.name = 'ChunkLoadError';
    expect(isChunkLoadError(chunkErr)).toBe(true);
    expect(isChunkLoadError(new Error('Permission denied'))).toBe(false);
    expect(isChunkLoadError(null)).toBe(false);
  });

  it('reloads once per URL using sessionStorage guard and skips second retry', () => {
    const storage = createMemoryStorage();
    const assign = vi.fn();
    const event = new NavigationError(1, '/patients', new Error('Failed to fetch dynamically imported module'));

    expect(recoverFromChunkNavigationError(event, storage, { assign })).toBe(true);
    expect(assign).toHaveBeenCalledTimes(1);
    expect(assign).toHaveBeenCalledWith('/patients');

    expect(recoverFromChunkNavigationError(event, storage, { assign })).toBe(false);
    expect(assign).toHaveBeenCalledTimes(1);

    clearChunkRetryFlag(storage);
    expect(recoverFromChunkNavigationError(event, storage, { assign })).toBe(true);
    expect(assign).toHaveBeenCalledTimes(2);
  });

  it('ignores non-chunk navigation errors', () => {
    const storage = createMemoryStorage();
    const assign = vi.fn();
    const event = new NavigationError(2, '/patients', new Error('Unexpected route error'));

    expect(recoverFromChunkNavigationError(event, storage, { assign })).toBe(false);
    expect(assign).not.toHaveBeenCalled();
  });
});
