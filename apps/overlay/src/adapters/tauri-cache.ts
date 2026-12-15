import { invoke } from '@tauri-apps/api/core';
import type { CacheEntry, CacheStorage } from '@poe2-pricecheck/core';

/**
 * Tauri v2 persistent JSON `CacheStorage` backed by Rust atomic file commands
 * stored under Tauri's `app_local_data_dir/cache`.
 */
export class TauriCacheStorage implements CacheStorage {
  async get<T = unknown>(key: string): Promise<CacheEntry<T> | null> {
    const raw = await invoke<string | null>('cache_read', { key });
    if (raw === null) {
      return null;
    }

    try {
      const parsed = JSON.parse(raw) as Partial<CacheEntry<T>>;
      if (
        typeof parsed !== 'object' ||
        parsed === null ||
        typeof parsed.fetchedAt !== 'number' ||
        !('data' in parsed)
      ) {
        return null;
      }

      const entry: CacheEntry<T> = {
        data: parsed.data as T,
        fetchedAt: parsed.fetchedAt,
      };
      if (typeof parsed.etag === 'string') {
        entry.etag = parsed.etag;
      }
      return entry;
    } catch {
      return null;
    }
  }

  async set<T = unknown>(key: string, entry: CacheEntry<T>): Promise<void> {
    await invoke<void>('cache_write', {
      key,
      value: JSON.stringify(entry),
    });
  }

  async delete(key: string): Promise<void> {
    await invoke<void>('cache_delete', { key });
  }
}
