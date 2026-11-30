// -----------------------------------------------------------------------------
// The leave service: reads the HR service, publishes the device states and
// fires the scene triggers.
//
// Gladys polls every employee device once a minute. Each poll:
//   1. reads the HR service again when the cached leaves are older than the
//      configured interval (`poll_frequency`, one hour by default);
//   2. computes today/tomorrow from the cache — cheap, so the states flip
//      right after midnight without any extra API call;
//   3. publishes the states that changed (publishChangedStates);
//   4. fires the scene triggers: a new leave appeared (`leave_added`), a leave
//      starts tomorrow (`leave_starting`), work resumes tomorrow
//      (`back_to_work`) — the last two at the configured evening hour, once.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { listEmployees } from './config.js';
import { addDays, localClock } from './dates.js';
import { buildEmployeeStates, employeeIds } from './devices/employee.js';
import { createLeaveCalendar, STATUSES, summarize } from './leaves.js';
import { ProviderError, providerOf } from './providers/index.js';
import { Store } from './store.js';

const logger = createLogger({ name: 'leaves' });

// Scene trigger keys, as declared in the manifest `scene_triggers`: stored in
// the users' scenes, never renamed.
export const TRIGGERS = {
  LEAVE_ADDED: 'leave_added',
  LEAVE_STARTING: 'leave_starting',
  BACK_TO_WORK: 'back_to_work',
};

// What is fetched around today: the recent past (a leave already started, a
// return to work after a weekend) and one year ahead.
const HORIZON_PAST_DAYS = 31;
const HORIZON_FUTURE_DAYS = 365;
// Gladys' poll ticks drift by a few milliseconds: a read due within the next
// half-minute runs now, so a one-hour interval does not slip to 61 minutes.
const POLL_TOLERANCE_MS = 30_000;
// Re-send an unchanged state now and then, so it stays recently dated.
const STATE_HEARTBEAT_MS = 6 * 60 * 60 * 1000;

/** The configuration lacks a value the provider needs. */
export class MissingConfigError extends Error {
  constructor(keys) {
    super(`Missing configuration: ${keys.join(', ')}`);
    this.name = 'MissingConfigError';
    this.keys = keys;
  }
}

/** A user-facing explanation of a failure, in the four languages. */
export function errorMessage(err) {
  if (err instanceof MissingConfigError) {
    return {
      en: `Complete the configuration: ${err.keys.join(', ')}.`,
      fr: `Complétez la configuration : ${err.keys.join(', ')}.`,
      de: `Vervollständigen Sie die Konfiguration: ${err.keys.join(', ')}.`,
      es: `Complete la configuración: ${err.keys.join(', ')}.`,
    };
  }
  if (err instanceof ProviderError && err.isAuthError) {
    return {
      en: `${err.provider} refused the API key: check it and its rights.`,
      fr: `${err.provider} a refusé la clé d'API : vérifiez-la, ainsi que ses droits.`,
      de: `${err.provider} hat den API-Schlüssel abgelehnt: Schlüssel und Rechte prüfen.`,
      es: `${err.provider} rechazó la clave de API: compruébela y sus permisos.`,
    };
  }
  if (err instanceof ProviderError) {
    return {
      en: `${err.provider} could not be read (${err.status || 'network'}), retrying later.`,
      fr: `Lecture de ${err.provider} impossible (${err.status || 'réseau'}), nouvel essai plus tard.`,
      de: `${err.provider} nicht lesbar (${err.status || 'Netzwerk'}), neuer Versuch später.`,
      es: `No se pudo leer ${err.provider} (${err.status || 'red'}), se reintentará.`,
    };
  }
  return {
    en: 'Unexpected error, check the integration logs.',
    fr: "Erreur inattendue, consultez les logs de l'intégration.",
    de: 'Unerwarteter Fehler, prüfen Sie die Protokolle der Integration.',
    es: 'Error inesperado, consulte los registros de la integración.',
  };
}

export const NO_EMPLOYEE_MESSAGE = {
  en: 'Add at least one employee id in the configuration.',
  fr: 'Ajoutez au moins un identifiant de salarié dans la configuration.',
  de: 'Fügen Sie in der Konfiguration mindestens eine Mitarbeiter-ID hinzu.',
  es: 'Añada al menos un identificador de empleado en la configuración.',
};

export class LeaveService {
  /**
   * @param {import('@gladysassistant/integration-sdk').GladysIntegration} gladys
   * @param {object} [options]
   * @param {Store} [options.store] persistent memory of the triggers
   * @param {() => Date} [options.now] clock (tests)
   * @param {() => void} [options.onChange] called when what the widget shows changed
   */
  constructor(gladys, { store = new Store(), now = () => new Date(), onChange = () => {} } = {}) {
    this.gladys = gladys;
    this.store = store;
    this.now = now;
    this.onChange = onChange;
    this.config = null;
    // deviceId -> { leaves, fetchedAt }
    this.cache = new Map();
    // deviceId -> last summary signature, to nudge the widget on a change only.
    this.signatures = new Map();
    this.lastStatus = null;
  }

  /** Apply a new (normalized) configuration: every employee is read again. */
  setConfig(config) {
    this.config = config;
    this.cache.clear();
    this.signatures.clear();
  }

  /** The followed employees, with their device external id. */
  employees() {
    return listEmployees(this.config).map((employee) => ({
      ...employee,
      deviceId: employeeIds(this.gladys, this.config, employee).device,
    }));
  }

  findEmployee(deviceId) {
    return this.employees().find((employee) => employee.deviceId === deviceId);
  }

  /** The user's local date and hour. */
  clock() {
    return localClock(this.now(), this.config.timezone);
  }

  /**
   * The leaves of one employee, from the cache or the HR service.
   * @param {{ force?: boolean }} [options] force: ignore the cache
   */
  async leavesOf(employee, { force = false } = {}) {
    const cached = this.cache.get(employee.deviceId);
    const age = cached ? this.now().getTime() - cached.fetchedAt : Infinity;
    if (!force && age < this.config.poll_frequency * 1000 - POLL_TOLERANCE_MS) {
      return cached.leaves;
    }
    const provider = providerOf(this.config);
    const missing = provider.missingConfig(this.config);
    if (missing.length > 0) {
      throw new MissingConfigError(missing);
    }
    const { date: today } = this.clock();
    const leaves = await provider.fetchLeaves(this.config, employee.id, {
      from: addDays(today, -HORIZON_PAST_DAYS),
      to: addDays(today, HORIZON_FUTURE_DAYS),
    });
    logger.debug(`${leaves.length} leave(s) read for ${employee.deviceId}`);
    this.cache.set(employee.deviceId, { leaves, fetchedAt: this.now().getTime() });
    return leaves;
  }

  /** Summary of one employee from the cache (empty before the first read). */
  summaryOf(employee) {
    const leaves = this.cache.get(employee.deviceId)?.leaves ?? [];
    return summarize(leaves, this.config, this.clock().date);
  }

  /** Whether the cache holds a successful read for this employee. */
  hasData(employee) {
    return this.cache.has(employee.deviceId);
  }

  /**
   * Handle one Gladys poll of a device. Resolves false for a device that is
   * not (or no longer) one of the followed employees.
   */
  async poll(deviceId) {
    const employee = this.findEmployee(deviceId);
    if (!employee) {
      return false;
    }
    try {
      await this.leavesOf(employee);
      await this.reportStatus(true);
    } catch (err) {
      logger.warn(`Leaves of ${deviceId} not read: ${err.message}`);
      await this.reportStatus(false, errorMessage(err));
      if (!this.hasData(employee)) {
        // Never publish "not on leave" on a guess: keep the last states.
        return true;
      }
    }
    await this.publish(employee);
    return true;
  }

  /** Publish the states, fire the due triggers and nudge the widget. */
  async publish(employee) {
    const summary = this.summaryOf(employee);
    await this.gladys.publishChangedStates(
      buildEmployeeStates(this.gladys, this.config, employee, summary),
      { heartbeat: STATE_HEARTBEAT_MS },
    );
    await this.fireTriggers(employee, summary);
    const signature = JSON.stringify([
      summary.today,
      summary.tomorrow,
      summary.periods.slice(0, 8),
    ]);
    if (this.signatures.get(employee.deviceId) !== signature) {
      this.signatures.set(employee.deviceId, signature);
      this.onChange();
    }
    return summary;
  }

  async fireTriggers(employee, summary) {
    const { date: today, hour } = this.clock();
    const detection = this.detectNewLeaves(employee, today);
    const events = [...detection.events];
    let changed = detection.changed;

    // The evening reminders: once per leave, at or after the configured hour.
    if (hour >= this.config.notify_hour) {
      const starting = summary.startingTomorrow;
      const startKey = `${TRIGGERS.LEAVE_STARTING}:${employee.deviceId}:${starting?.start}`;
      if (starting && !this.store.hasFired(startKey)) {
        events.push([
          TRIGGERS.LEAVE_STARTING,
          {
            device: employee.deviceId,
            start_date: starting.start,
            end_date: starting.end,
            days: starting.days,
            leave_type: starting.type,
            first_day_part: starting.firstDayPart,
            return_date: starting.returnDate,
          },
          startKey,
          starting.start,
        ]);
      }
      const returning = summary.returningTomorrow;
      const backKey = `${TRIGGERS.BACK_TO_WORK}:${employee.deviceId}:${returning?.returnDate}`;
      if (returning && !this.store.hasFired(backKey)) {
        events.push([
          TRIGGERS.BACK_TO_WORK,
          {
            device: employee.deviceId,
            return_date: returning.returnDate,
            start_date: returning.start,
            end_date: returning.end,
            days: returning.days,
          },
          backKey,
          returning.returnDate,
        ]);
      }
    }

    for (const [key, data, firedKey, firedDate] of events) {
      try {
        await this.gladys.publishSceneEvent(key, data);
        logger.info(`Scene trigger ${key} fired for ${employee.deviceId}`);
        if (firedKey) {
          this.store.markFired(firedKey, firedDate);
          changed = true;
        }
      } catch (err) {
        // Not remembered: retried at the next poll.
        logger.error(`Scene trigger ${key} not fired`, err);
      }
    }
    if (changed) {
      this.store.prune(today);
      await this.store.save();
    }
  }

  /**
   * Compare the leaves read with the ones already seen. The first read of a
   * device is a silent baseline: only leaves created afterwards are "added".
   */
  detectNewLeaves(employee, today) {
    const cached = this.cache.get(employee.deviceId);
    if (!cached) {
      return { events: [], changed: false };
    }
    const visible = cached.leaves.filter(
      (leave) => leave.status === STATUSES.APPROVED || this.config.include_pending,
    );
    const ids = new Set(visible.map((leave) => leave.id));
    const known = this.store.knownLeaves(employee.deviceId);
    const changed = !known || known.size !== ids.size || [...ids].some((id) => !known.has(id));
    if (!changed) {
      return { events: [], changed: false };
    }
    this.store.setKnownLeaves(employee.deviceId, ids);
    if (!known) {
      return { events: [], changed: true };
    }
    const events = [];
    for (const leave of visible) {
      if (known.has(leave.id)) {
        continue;
      }
      // Its days actually taken (weekends and public holidays excluded).
      const calendar = createLeaveCalendar([leave], { ...this.config, include_pending: true });
      const days = leave.days.map(({ date }) => calendar.day(date)).filter((d) => d.onLeave);
      if (days.length === 0 || days.at(-1).date < today) {
        continue;
      }
      events.push([
        TRIGGERS.LEAVE_ADDED,
        {
          device: employee.deviceId,
          start_date: days[0].date,
          end_date: days.at(-1).date,
          days: days.reduce((sum, d) => sum + (d.leavePart === 'full' ? 1 : 0.5), 0),
          leave_type: leave.type,
          status: leave.status,
        },
      ]);
    }
    return { events, changed: true };
  }

  /**
   * Read every employee again now (scene action, widget button, manual action).
   * Never fires a scene trigger itself: a scene bound to a trigger and calling
   * this action would loop. The next poll publishes and fires what is due.
   * @returns {Promise<{ employee: object, summary?: object, error?: Error }[]>}
   */
  async refreshAll({ deviceId } = {}) {
    const employees = this.employees().filter(
      (employee) => !deviceId || employee.deviceId === deviceId,
    );
    const results = [];
    for (const employee of employees) {
      try {
        await this.leavesOf(employee, { force: true });
        const summary = this.summaryOf(employee);
        await this.gladys.publishChangedStates(
          buildEmployeeStates(this.gladys, this.config, employee, summary),
          { heartbeat: STATE_HEARTBEAT_MS },
        );
        results.push({ employee, summary });
      } catch (err) {
        results.push({ employee, error: err });
      }
    }
    const failure = results.find((result) => result.error);
    if (failure) {
      await this.reportStatus(false, errorMessage(failure.error));
    } else if (results.length > 0) {
      await this.reportStatus(true);
    }
    return results;
  }

  /** Report the connection status shown in the Configuration screen, on a change only. */
  async reportStatus(connected, message) {
    const signature = JSON.stringify([connected, message ?? null]);
    if (this.lastStatus === signature) {
      return;
    }
    this.lastStatus = signature;
    await this.gladys.setConnectionStatus(connected, message).catch((err) => {
      this.lastStatus = null;
      logger.warn(`Connection status not reported: ${err.message}`);
    });
  }

  /** Startup check: say what is missing before the first poll. */
  async reportInitialStatus() {
    this.lastStatus = null;
    if (this.employees().length === 0) {
      await this.reportStatus(false, NO_EMPLOYEE_MESSAGE);
      return;
    }
    const missing = providerOf(this.config).missingConfig(this.config);
    if (missing.length > 0) {
      await this.reportStatus(false, errorMessage(new MissingConfigError(missing)));
    }
  }
}
