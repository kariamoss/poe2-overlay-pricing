import { describe, expect, it } from 'vitest';
import type { CacheEntry, CacheStorage, HttpRequest, HttpResponse, HttpTransport } from '@poe2-pricecheck/core';
import {
  checkLatestGithubRelease,
  compareSemver,
  extractGithubOwnerRepo,
  GITHUB_RELEASE_CACHE_KEY,
  isStrictlyNewerVersion,
  normalizeVersionTag,
} from '../src/services/update-checker.js';
import {
  DEFAULT_REMOTE_META_WEIGHTS_URL,
  DEFAULT_USER_SETTINGS,
  sanitizeUserSettings,
} from '../src/services/user-settings.js';

class MemoryCacheStorage implements CacheStorage {
  private readonly store = new Map<string, CacheEntry<unknown>>();

  async get<T>(key: string): Promise<CacheEntry<T> | null> {
    return (this.store.get(key) as CacheEntry<T> | undefined) ?? null;
  }

  async set<T>(key: string, entry: CacheEntry<T>): Promise<void> {
    this.store.set(key, entry);
  }

  async delete(key: string): Promise<void> {
    this.store.delete(key);
  }
}

describe('Onboarding user-settings flag', () => {
  it('defaults hasCompletedOnboarding to false and preserves boolean values on sanitize', () => {
    expect(DEFAULT_USER_SETTINGS.hasCompletedOnboarding).toBe(false);
    expect(sanitizeUserSettings(undefined).hasCompletedOnboarding).toBe(false);
    expect(sanitizeUserSettings({}).hasCompletedOnboarding).toBe(false);
    expect(sanitizeUserSettings({ hasCompletedOnboarding: true }).hasCompletedOnboarding).toBe(true);
    expect(sanitizeUserSettings({ hasCompletedOnboarding: 'yes' }).hasCompletedOnboarding).toBe(false);
  });
});

describe('GitHub release update checker', () => {
  it('extracts owner/repo from raw.githubusercontent.com and github.com URLs with default fallback', () => {
    expect(extractGithubOwnerRepo(DEFAULT_REMOTE_META_WEIGHTS_URL)).toEqual({
      owner: 'kariamoss',
      repo: 'poe2-overlay-pricing',
    });

    expect(
      extractGithubOwnerRepo('https://github.com/acme/custom-poe2-overlay/raw/main/meta-weights.json'),
    ).toEqual({
      owner: 'acme',
      repo: 'custom-poe2-overlay',
    });

    // Empty or non-GitHub URL falls back cleanly to DEFAULT_REMOTE_META_WEIGHTS_URL
    expect(extractGithubOwnerRepo('')).toEqual({
      owner: 'kariamoss',
      repo: 'poe2-overlay-pricing',
    });
    expect(extractGithubOwnerRepo('https://example.com/meta-weights.json')).toEqual({
      owner: 'kariamoss',
      repo: 'poe2-overlay-pricing',
    });
  });

  it('normalizes tags and compares SemVer strictly', () => {
    expect(normalizeVersionTag('v0.3.0')).toBe('0.3.0');
    expect(normalizeVersionTag('V1.2.0')).toBe('1.2.0');

    expect(compareSemver('v0.3.0', '0.2.0')).toBe(1);
    expect(compareSemver('1.0.1', 'v1.0.1')).toBe(0);
    expect(compareSemver('1.0.1', '1.1.0')).toBe(-1);

    expect(isStrictlyNewerVersion('v1.1.0', '1.0.1')).toBe(true);
    expect(isStrictlyNewerVersion('v1.0.1', '1.0.1')).toBe(false);
    expect(isStrictlyNewerVersion('v1.0.0', '1.0.1')).toBe(false);
    expect(isStrictlyNewerVersion('v1.0.1-rc.1', '1.0.1')).toBe(false);
  });

  it('queries GitHub /releases/latest with Accept header, caches for 24h, and fails silently on error', async () => {
    const cache = new MemoryCacheStorage();
    const requests: HttpRequest[] = [];
    let currentTime = 1_000_000;

    const transport: HttpTransport = {
      async request(req: HttpRequest): Promise<HttpResponse> {
        requests.push(req);
        return {
          status: 200,
          headers: {},
          body: JSON.stringify({
            tag_name: 'v1.2.0',
            html_url: 'https://github.com/kariamoss/poe2-overlay-pricing/releases/tag/v1.2.0',
            draft: false,
            prerelease: false,
          }),
        };
      },
    };

    const first = await checkLatestGithubRelease({
      currentVersion: '1.0.1',
      configuredMetaUrl: DEFAULT_REMOTE_META_WEIGHTS_URL,
      transport,
      cache,
      now: () => currentTime,
    });

    expect(requests).toHaveLength(1);
    expect(requests[0]?.url).toBe(
      'https://api.github.com/repos/kariamoss/poe2-overlay-pricing/releases/latest',
    );
    expect(requests[0]?.headers?.['Accept']).toBe('application/vnd.github+json');
    expect(first).toMatchObject({
      currentVersion: '1.0.1',
      latestVersion: '1.2.0',
      tagName: 'v1.2.0',
      htmlUrl: 'https://github.com/kariamoss/poe2-overlay-pricing/releases/tag/v1.2.0',
      hasUpdate: true,
      repo: 'kariamoss/poe2-overlay-pricing',
    });

    // Cached within 24h -> 0 extra network request
    currentTime += 12 * 60 * 60 * 1000;
    const second = await checkLatestGithubRelease({
      currentVersion: '1.0.1',
      configuredMetaUrl: DEFAULT_REMOTE_META_WEIGHTS_URL,
      transport,
      cache,
      now: () => currentTime,
    });
    expect(requests).toHaveLength(1);
    expect(second?.hasUpdate).toBe(true);

    // After 24h -> refreshes; if offline / error, returns null silently
    currentTime += 13 * 60 * 60 * 1000;
    const failingTransport: HttpTransport = {
      async request(): Promise<HttpResponse> {
        throw new Error('Network unreachable');
      },
    };
    const third = await checkLatestGithubRelease({
      currentVersion: '1.0.1',
      configuredMetaUrl: DEFAULT_REMOTE_META_WEIGHTS_URL,
      transport: failingTransport,
      cache,
      now: () => currentTime,
    });
    expect(third).toBeNull();
    expect(await cache.get(GITHUB_RELEASE_CACHE_KEY)).not.toBeNull();
  });
});
