// -----------------------------------------------------------------------------
// Provider registry: one entry per value of the `provider` config select.
//
// Each provider exposes:
//   - key, label
//   - missingConfig(config): the config keys still to fill in ([] = ready)
//   - fetchLeaves(config, employeeId, { from, to }): normalized leaves (see
//     src/leaves.js); throws a ProviderError when the service refuses
// -----------------------------------------------------------------------------

import { PROVIDERS } from '../config.js';
import { parseManualLeaves } from '../leaves.js';
import { factorial } from './factorial.js';
import { lucca } from './lucca.js';
import { payfit } from './payfit.js';

// The manual list: typed in the configuration, read locally, no network.
const manual = {
  key: PROVIDERS.MANUAL,
  label: 'Manual',
  missingConfig() {
    return [];
  },
  async fetchLeaves(config) {
    return parseManualLeaves(config.manual_leaves).leaves;
  },
};

export const PROVIDER_REGISTRY = {
  [PROVIDERS.LUCCA]: lucca,
  [PROVIDERS.PAYFIT]: payfit,
  [PROVIDERS.FACTORIAL]: factorial,
  [PROVIDERS.MANUAL]: manual,
};

export function providerOf(config) {
  return PROVIDER_REGISTRY[config.provider];
}

export { ProviderError } from './http.js';
