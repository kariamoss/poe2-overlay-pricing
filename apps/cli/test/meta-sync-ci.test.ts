import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  TradeClientError,
  TradeDataError,
  type MetaSyncSnapshot,
  type TradeStatCategory,
} from '@poe2-pricecheck/core';
import { describe, expect, it } from 'vitest';
import { calibrateAndWriteOutputs, isHttp403Error } from '../src/meta-sync.js';

const MINIMAL_STATS: TradeStatCategory[] = [
  {
    id: 'explicit',
    entries: [{ id: 'explicit.stat_3299347043', text: '# to maximum Life', type: 'explicit' }],
  },
];

describe('meta-sync CI safeguards', () => {
  it('detects HTTP 403 Cloudflare blocks across TradeClientError, TradeDataError, and generic errors', () => {
    expect(isHttp403Error(new TradeClientError('search', 'Forbidden', 403))).toBe(true);
    expect(isHttp403Error(new TradeDataError('stats', 'HTTP 403', 403))).toBe(true);
    expect(isHttp403Error(new Error('Cloudflare challenge triggered (HTTP 403)'))).toBe(true);
    expect(isHttp403Error(new TradeClientError('search', 'Too Many Requests', 429))).toBe(false);
  });

  it('refuses to overwrite existing meta-weights.json when fewer than --min-slots are collected', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'poe2-meta-ci-'));
    try {
      const outPath = join(dir, 'meta-weights.json');
      const reportPath = join(dir, 'meta-report.md');
      const sentinel = '{"sentinel":"keep-intact"}\n';
      await writeFile(outPath, sentinel, 'utf8');

      const partialSnapshot: MetaSyncSnapshot = {
        version: 1,
        league: 'Standard',
        collectedAt: '2026-12-15T00:00:00.000Z',
        slots: {
          'weapon.bow': {
            slot: 'weapon.bow',
            completed: true,
            highTierItems: [],
            lowTierItems: [],
          },
        },
      };

      await expect(
        calibrateAndWriteOutputs({
          snapshot: partialSnapshot,
          statsData: MINIMAL_STATS,
          outAbsPath: outPath,
          reportAbsPath: reportPath,
          minSlots: 15,
          reportMeta: {},
        }),
      ).rejects.toThrow(/Couverture insuffisante/);

      const after = await readFile(outPath, 'utf8');
      expect(after).toBe(sentinel);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('writes validated meta-weights.json and meta-report.md when >= minSlots succeed', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'poe2-meta-ci-ok-'));
    try {
      const outPath = join(dir, 'meta-weights.json');
      const reportPath = join(dir, 'meta-report.md');

      const snapshot: MetaSyncSnapshot = {
        version: 1,
        league: 'Conquerors of Wraeclast',
        collectedAt: '2026-12-15T00:00:00.000Z',
        slots: {
          'weapon.bow': {
            slot: 'weapon.bow',
            completed: true,
            highTierItems: [],
            lowTierItems: [],
          },
          'armour.boots': {
            slot: 'armour.boots',
            completed: true,
            highTierItems: [],
            lowTierItems: [],
          },
        },
      };

      const res = await calibrateAndWriteOutputs({
        snapshot,
        statsData: MINIMAL_STATS,
        outAbsPath: outPath,
        reportAbsPath: reportPath,
        minSlots: 2,
        reportMeta: {},
      });

      expect(res.weights.version).toBe(1);
      expect(res.weights.league).toBe('Conquerors of Wraeclast');
      const writtenJson = JSON.parse(await readFile(outPath, 'utf8')) as { version: number };
      expect(writtenJson.version).toBe(1);
      const writtenReport = await readFile(reportPath, 'utf8');
      expect(writtenReport).toContain('Conquerors of Wraeclast');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
