export interface CacheEntry<T = unknown> {
  data: T;
  fetchedAt: number;
  etag?: string;
}

export interface CacheStorage {
  get<T = unknown>(key: string): Promise<CacheEntry<T> | null>;
  set<T = unknown>(key: string, entry: CacheEntry<T>): Promise<void>;
  delete(key: string): Promise<void>;
}

/**
 * Pure in-memory `CacheStorage` implementation (useful for unit tests and non-Node runtimes).
 */
export class MemoryCacheStorage implements CacheStorage {
  private readonly store = new Map<string, CacheEntry<unknown>>();

  async get<T = unknown>(key: string): Promise<CacheEntry<T> | null> {
    const entry = this.store.get(key);
    return (entry as CacheEntry<T> | undefined) ?? null;
  }

  async set<T = unknown>(key: string, entry: CacheEntry<T>): Promise<void> {
    this.store.set(key, entry);
  }

  async delete(key: string): Promise<void> {
    this.store.delete(key);
  }
}
