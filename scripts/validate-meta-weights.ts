import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { validateMetaWeights } from '@poe2-pricecheck/core';

interface ValidateCliArgs {
  filePath: string;
  minSlots: number;
}

function parseArgs(argv: string[]): ValidateCliArgs {
  let filePath = 'meta-weights.json';
  let minSlots = 15;

  for (let i = 2; i < argv.length; i++) {
    const arg = argv[i]!;
    if ((arg === '--file' || arg === '-f') && argv[i + 1]) {
      filePath = argv[++i]!;
    } else if (arg === '--min-slots' && argv[i + 1]) {
      const parsed = Number(argv[++i]);
      if (!Number.isFinite(parsed) || parsed < 1) {
        throw new Error(`Valeur invalide pour --min-slots : ${argv[i]}`);
      }
      minSlots = Math.floor(parsed);
    }
  }

  return { filePath, minSlots };
}

async function main(): Promise<void> {
  const { filePath, minSlots } = parseArgs(process.argv);
  const absPath = resolve(process.cwd(), filePath);

  const rawText = await readFile(absPath, 'utf8');
  const parsedJson: unknown = JSON.parse(rawText);
  const validated = validateMetaWeights(parsedJson);

  if (!validated.ok) {
    console.error(`Validation MetaWeights échouée (${absPath}) : ${validated.error}`);
    process.exitCode = 1;
    return;
  }

  const { weights, warnings } = validated;
  const totalSlots = Object.keys(weights.slotTagWeights).length;
  const analyzedSlots = weights.sampleSummary?.slotsAnalyzed ?? totalSlots;
  const overridesCount = Object.keys(weights.statOverrides).length;

  if (totalSlots < minSlots) {
    console.error(
      `Couverture de slots insuffisante dans ${absPath} : ${totalSlots} slot(s) présents (minimum requis : ${minSlots}).`,
    );
    process.exitCode = 1;
    return;
  }

  if (weights.sampleSummary && weights.sampleSummary.slotsAnalyzed < minSlots) {
    console.error(
      `Nombre de slots analysés insuffisant dans sampleSummary : ${weights.sampleSummary.slotsAnalyzed} < ${minSlots}.`,
    );
    process.exitCode = 1;
    return;
  }

  for (const w of warnings) {
    console.warn(`[meta:validate] ${w}`);
  }

  console.log(
    `meta:validate OK — ${filePath} (v${weights.version}, source=${weights.source}, ligue="${weights.league}", slots=${totalSlots}, analysés=${analyzedSlots}, overrides=${overridesCount})`,
  );
}

main().catch((err) => {
  console.error('Erreur meta:validate:', err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
