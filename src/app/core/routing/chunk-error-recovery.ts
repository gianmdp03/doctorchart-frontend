import { isPlatformBrowser } from '@angular/common';
import { DestroyRef, inject, PLATFORM_ID } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, NavigationError, Router } from '@angular/router';
import { filter } from 'rxjs';

const CHUNK_RETRY_STORAGE_KEY = 'app:chunk-retry-url';
const CHUNK_ERROR_PATTERN =
  /ChunkLoadError|Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module/i;

export interface ChunkNavigationTarget {
  assign(url: string): void;
}

export function isChunkLoadError(error: unknown): boolean {
  if (!error) return false;
  if (typeof error === 'string') return CHUNK_ERROR_PATTERN.test(error);
  if (error instanceof Error) {
    return error.name === 'ChunkLoadError' || CHUNK_ERROR_PATTERN.test(error.message);
  }
  if (typeof error === 'object' && 'message' in error) {
    return CHUNK_ERROR_PATTERN.test(String((error as { message: unknown }).message));
  }
  return false;
}

export function isSafeRelativeUrl(url: string | null | undefined): url is string {
  return (
    typeof url === 'string' &&
    url.startsWith('/') &&
    !url.startsWith('//') &&
    !/[\\\u0000-\u001f\u007f]/.test(url)
  );
}

export function recoverFromChunkNavigationError(
  event: Pick<NavigationError, 'error' | 'url'>,
  storage: Pick<Storage, 'getItem' | 'setItem'> | null | undefined,
  locationTarget: ChunkNavigationTarget | null | undefined,
): boolean {
  if (!isSafeRelativeUrl(event.url) || !isChunkLoadError(event.error) || !storage || !locationTarget) {
    return false;
  }

  try {
    if (storage.getItem(CHUNK_RETRY_STORAGE_KEY) === event.url) {
      return false;
    }
    storage.setItem(CHUNK_RETRY_STORAGE_KEY, event.url);
  } catch {
    return false;
  }

  locationTarget.assign(event.url);
  return true;
}

export function clearChunkRetryFlag(storage: Pick<Storage, 'removeItem'> | null | undefined): void {
  if (!storage) return;
  try {
    storage.removeItem(CHUNK_RETRY_STORAGE_KEY);
  } catch {
    // Ignore storage access errors in restricted browser contexts.
  }
}

export function handleChunkNavigationError(event: NavigationError): void {
  if (!isPlatformBrowser(inject(PLATFORM_ID))) return;
  recoverFromChunkNavigationError(event, window.sessionStorage, window.location);
}

export function registerChunkRetryReset(): void {
  if (!isPlatformBrowser(inject(PLATFORM_ID))) return;
  const router = inject(Router);
  const destroyRef = inject(DestroyRef);
  router.events
    .pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      takeUntilDestroyed(destroyRef),
    )
    .subscribe(() => clearChunkRetryFlag(window.sessionStorage));
}
