import type { CacheStorage, HttpTransport } from '@poe2-pricecheck/core';
import { DEFAULT_REMOTE_META_WEIGHTS_URL } from './user-settings.js';

export const GITHUB_RELEASE_CACHE_KEY = 'github-latest-release';
export const GITHUB_RELEASE_TTL_MS = 24 * 60 * 60 * 1000;

export interface GithubRepoSlug {
  owner: string;
  repo: string;
}

interface CachedReleasePayload {
  repo: string;
  tagName: string;
  latestVersion: string;
  htmlUrl: string;
}

export interface ReleaseCheckResult {
  currentVersion: string;
  latestVersion?: string;
  tagName?: string;
  htmlUrl?: string;
  hasUpdate: boolean;
  repo: string;
  checkedAt: number;
}

interface ParsedSemver {
  major: number;
  minor: number;
  patch: number;
  pre: string | null;
}

const VALID_SLUG_PART = /^[A-Za-z0-9_.-]+$/;
const RESERVED_GITHUB_PATHS = new Set([
  'about',
  'blog',
  'explore',
  'features',
  'gist',
  'login',
  'marketplace',
  'new',
  'notifications',
  'orgs',
  'search',
  'settings',
  'sponsors',
  'topics',
  'trending',
]);

function tryExtractSlugFromUrl(rawUrl: string | undefined): GithubRepoSlug | null {
  if (!rawUrl || !rawUrl.trim()) {
    return null;
  }
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  const segments = parsed.pathname
    .split('/')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  if (host === 'raw.githubusercontent.com' || host === 'cdn.jsdelivr.net') {
    const startIdx = host === 'cdn.jsdelivr.net' && segments[0] === 'gh' ? 1 : 0;
    const owner = segments[startIdx];
    const repoRaw = segments[startIdx + 1]?.split('@')[0];
    if (
      owner &&
      repoRaw &&
      VALID_SLUG_PART.test(owner) &&
      VALID_SLUG_PART.test(repoRaw)
    ) {
      return { owner, repo: repoRaw.replace(/\.git$/i, '') };
    }
    return null;
  }

  if (host === 'github.com' || host === 'www.github.com') {
    const owner = segments[0];
    const repoRaw = segments[1];
    if (
      owner &&
      repoRaw &&
      !RESERVED_GITHUB_PATHS.has(owner.toLowerCase()) &&
      VALID_SLUG_PART.test(owner) &&
      VALID_SLUG_PART.test(repoRaw)
    ) {
      return { owner, repo: repoRaw.replace(/\.git$/i, '') };
    }
    return null;
  }

  return null;
}

/**
 * Extract `{ owner, repo }` from the configured remote `meta-weights.json` URL,
 * falling back to `DEFAULT_REMOTE_META_WEIGHTS_URL`.
 */
export function extractGithubOwnerRepo(
  configuredUrl?: string,
  fallbackUrl = DEFAULT_REMOTE_META_WEIGHTS_URL,
): GithubRepoSlug | null {
  return tryExtractSlugFromUrl(configuredUrl) ?? tryExtractSlugFromUrl(fallbackUrl);
}

/**
 * Strip leading `v`/`V` prefix from a release tag (e.g. `v0.3.0` -> `0.3.0`).
 */
export function normalizeVersionTag(raw: string): string {
  return raw.trim().replace(/^v/i, '');
}

export function parseSemver(raw: string): ParsedSemver | null {
  const cleaned = normalizeVersionTag(raw);
  const match = cleaned.match(
    /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/,
  );
  if (!match) {
    return null;
  }
  const major = Number.parseInt(match[1]!, 10);
  const minor = Number.parseInt(match[2]!, 10);
  const patch = Number.parseInt(match[3]!, 10);
  if (!Number.isFinite(major) || !Number.isFinite(minor) || !Number.isFinite(patch)) {
    return null;
  }
  return {
    major,
    minor,
    patch,
    pre: match[4] ?? null,
  };
}

function comparePreRelease(a: string | null, b: string | null): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;

  const partsA = a.split('.');
  const partsB = b.split('.');
  const len = Math.max(partsA.length, partsB.length);
  for (let i = 0; i < len; i++) {
    const pa = partsA[i];
    const pb = partsB[i];
    if (pa === undefined) return -1;
    if (pb === undefined) return 1;

    const numA = /^\d+$/.test(pa) ? Number.parseInt(pa, 10) : null;
    const numB = /^\d+$/.test(pb) ? Number.parseInt(pb, 10) : null;
    if (numA !== null && numB !== null) {
      if (numA !== numB) return numA > numB ? 1 : -1;
    } else if (numA !== null) {
      return -1;
    } else if (numB !== null) {
      return 1;
    } else if (pa !== pb) {
      return pa > pb ? 1 : -1;
    }
  }
  return 0;
}

/**
 * Compare two SemVer versions (`1` if `a > b`, `-1` if `a < b`, `0` if equal).
 */
export function compareSemver(a: string, b: string): number {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) {
    return 0;
  }
  if (pa.major !== pb.major) return pa.major > pb.major ? 1 : -1;
  if (pa.minor !== pb.minor) return pa.minor > pb.minor ? 1 : -1;
  if (pa.patch !== pb.patch) return pa.patch > pb.patch ? 1 : -1;
  return comparePreRelease(pa.pre, pb.pre);
}

export function isStrictlyNewerVersion(candidateTag: string, currentVersion: string): boolean {
  const cand = parseSemver(candidateTag);
  const cur = parseSemver(currentVersion);
  if (!cand || !cur) {
    return false;
  }
  return compareSemver(candidateTag, currentVersion) > 0;
}

function isSafeHttpUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') {
    return false;
  }
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export interface CheckLatestReleaseOptions {
  currentVersion: string;
  configuredMetaUrl?: string;
  transport: HttpTransport;
  cache: CacheStorage;
  now?: () => number;
}

/**
 * Check GitHub Releases (`/releases/latest`) silently with a 24h local cache.
 * Never throws on network errors or non-2xx responses.
 */
export async function checkLatestGithubRelease(
  options: CheckLatestReleaseOptions,
): Promise<ReleaseCheckResult | null> {
  const now = options.now ?? (() => Date.now());
  const currentVersion = normalizeVersionTag(options.currentVersion);
  const slug = extractGithubOwnerRepo(options.configuredMetaUrl);
  if (!slug) {
    return null;
  }
  const repoKey = `${slug.owner}/${slug.repo}`;

  const buildResult = (cached: CachedReleasePayload, checkedAt: number): ReleaseCheckResult => {
    const hasUpdate = isStrictlyNewerVersion(cached.tagName, currentVersion);
    return {
      currentVersion,
      latestVersion: cached.latestVersion,
      tagName: cached.tagName,
      htmlUrl: cached.htmlUrl,
      hasUpdate,
      repo: cached.repo,
      checkedAt,
    };
  };

  try {
    const entry = await options.cache.get<CachedReleasePayload>(GITHUB_RELEASE_CACHE_KEY);
    if (
      entry?.data &&
      entry.data.repo === repoKey &&
      isSafeHttpUrl(entry.data.htmlUrl) &&
      now() - entry.fetchedAt < GITHUB_RELEASE_TTL_MS
    ) {
      return buildResult(entry.data, entry.fetchedAt);
    }
  } catch {
    // Ignore corrupted release cache and proceed to silent refresh
  }

  try {
    const apiUrl = `https://api.github.com/repos/${encodeURIComponent(slug.owner)}/${encodeURIComponent(slug.repo)}/releases/latest`;
    const response = await options.transport.request({
      method: 'GET',
      url: apiUrl,
      headers: {
        Accept: 'application/vnd.github+json',
      },
      timeoutMs: 8_000,
    });

    if (response.status < 200 || response.status >= 300) {
      return null;
    }

    const parsed: unknown = JSON.parse(response.body);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    const obj = parsed as Record<string, unknown>;
    if (obj['draft'] === true || obj['prerelease'] === true) {
      return null;
    }

    const rawTag = typeof obj['tag_name'] === 'string' ? obj['tag_name'].trim() : '';
    const htmlUrl = isSafeHttpUrl(obj['html_url']) ? obj['html_url'].trim() : '';
    const latestVersion = normalizeVersionTag(rawTag);
    if (!rawTag || !htmlUrl || !parseSemver(latestVersion)) {
      return null;
    }

    const payload: CachedReleasePayload = {
      repo: repoKey,
      tagName: rawTag,
      latestVersion,
      htmlUrl,
    };
    const fetchedAt = now();
    await options.cache.set<CachedReleasePayload>(GITHUB_RELEASE_CACHE_KEY, {
      data: payload,
      fetchedAt,
    });

    return buildResult(payload, fetchedAt);
  } catch {
    return null;
  }
}
