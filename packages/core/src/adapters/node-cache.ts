import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { CacheEntry, CacheStorage } from '../data/cache-storage.js';

function sanitizeKey(key: string): string {
  return key.replace(/[^a-zA-Z0-9._-]/g, '_');
}

/**
 * JSON-file backed `CacheStorage` implementation for Node.js (used by the CLI).
 */
export class JsonFileCacheStorage implements CacheStorage {
  private readonly dirPath: string;

  constructor(dirPath: string) {
    this.dirPath = dirPath;
  }

  async get<T = unknown>(key: string): Promise<CacheEntry<T> | null> {
    const filePath = this.filePathFor(key);
    try {
      const raw = await readFile(filePath, 'utf8');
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
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code === 'ENOENT' || err instanceof SyntaxError) {
        return null;
      }
      throw err;
    }
  }

  async set<T = unknown>(key: string, entry: CacheEntry<T>): Promise<void> {
    await mkdir(this.dirPath, { recursive: true });
    const filePath = this.filePathFor(key);
    const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
    await writeFile(tmpPath, JSON.stringify(entry), 'utf8');
    await rename(tmpPath, filePath);
  }

  async delete(key: string): Promise<void> {
    try {
      await unlink(this.filePathFor(key));
    } catch (err) {
      if ((err as { code?: string }).code !== 'ENOENT') {
        throw err;
      }
    }
  }

  private filePathFor(key: string): string {
    return join(this.dirPath, `${sanitizeKey(key)}.json`);
  }
}
