import {
  DEFAULT_META_WEIGHTS,
  validateMetaWeights,
  type MetaWeights,
} from '@poe2-pricecheck/core';
import rawBundledMetaWeights from '../../../../meta-weights.json';

const validated = validateMetaWeights(rawBundledMetaWeights);

/**
 * Latest calibrated `meta-weights.json` bundled inside the overlay binary as
 * offline-ready fallback before any remote sync or user import.
 */
export const BUNDLED_META_WEIGHTS: MetaWeights = validated.ok
  ? validated.weights
  : DEFAULT_META_WEIGHTS;
