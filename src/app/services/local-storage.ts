import { inject, PLATFORM_ID, Service } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

/**
 * JSON values in localStorage. A no-op on the prerender server, and when the browser blocks
 * storage, so a store can always read and write without a platform check of its own.
 */
@Service()
export class LocalStorage {
  private readonly inBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  /** The parsed value under `key`, or null when there is none or it is malformed. */
  read<T>(key: string, parse: (raw: unknown) => T | null): T | null {
    if (!this.inBrowser) return null;
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? null : parse(JSON.parse(raw));
    } catch {
      return null;
    }
  }

  write(key: string, value: unknown): void {
    if (!this.inBrowser) return;
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* storage blocked: the app runs without memory */
    }
  }
}
