// -----------------------------------------------------------------------------
// Manifest actions: the buttons of the Configuration screen, registered by
// index.js with `gladys.onAction(key, ...)`. The resolved message is shown
// under the button.
// -----------------------------------------------------------------------------

import { parseManualLeaves } from './leaves.js';
import { NO_EMPLOYEE_MESSAGE, errorMessage } from './service.js';

export const ACTIONS = {
  // Read every employee now and say what was found, or why it failed.
  async test_connection(service) {
    if (service.employees().length === 0) {
      return NO_EMPLOYEE_MESSAGE;
    }
    const results = await service.refreshAll();
    const failure = results.find((result) => result.error);
    if (failure) {
      return errorMessage(failure.error);
    }
    const periods = results.reduce((sum, { summary }) => sum + summary.periods.length, 0);
    const people = results.length;
    const ignored =
      service.config.provider === 'manual'
        ? parseManualLeaves(service.config.manual_leaves).errors
        : [];
    const warning =
      ignored.length > 0 ? ` (${ignored.length} ✗: ${ignored.slice(0, 3).join(' | ')})` : '';
    return {
      en: `Connected: ${people} employee(s), ${periods} upcoming leave period(s).${warning}`,
      fr: `Connecté : ${people} salarié(s), ${periods} période(s) de congé à venir.${warning}`,
      de: `Verbunden: ${people} Mitarbeiter, ${periods} kommende Urlaubszeiträume.${warning}`,
      es: `Conectado: ${people} empleado(s), ${periods} periodo(s) de vacaciones próximos.${warning}`,
    };
  },
};
