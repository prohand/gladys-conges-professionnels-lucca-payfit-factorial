// -----------------------------------------------------------------------------
// Dashboard widget (manifest `widgets`), registered by index.js with
// `gladys.onWidgetGet` / `gladys.onWidgetAction`.
//
// `leave_overview` shows, for one employee: the days until the next leave
// (live tile), today and tomorrow (working day, on leave, public holiday),
// the upcoming leaves, and a button to read the HR service now.
//
// The content is declarative (the core renders it): no HTML, no CSS. Texts
// are multi-language objects picked by the core; dates are formatted here in
// the language of the user viewing the dashboard.
// -----------------------------------------------------------------------------

import { createLogger, WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { formatDate } from './dates.js';
import { FEATURES, employeeIds } from './devices/employee.js';
import { errorMessage } from './service.js';

const logger = createLogger({ name: 'widgets' });

// Widget key, as declared in the manifest: never renamed.
export const LEAVE_OVERVIEW_WIDGET = 'leave_overview';
// Keys of the button actions of the content.
export const WIDGET_ACTIONS = { REFRESH: 'refresh' };

const MAX_LISTED_LEAVES = 5;

const LABELS = {
  today: { en: 'Today', fr: "Aujourd'hui", de: 'Heute', es: 'Hoy' },
  tomorrow: { en: 'Tomorrow', fr: 'Demain', de: 'Morgen', es: 'Mañana' },
  untilNext: {
    en: 'Days to leave',
    fr: 'Jours avant congé',
    de: 'Tage bis Urlaub',
    es: 'Días hasta vacaciones',
  },
  refresh: { en: 'Refresh', fr: 'Actualiser', de: 'Aktualisieren', es: 'Actualizar' },
  upcoming: {
    en: 'Upcoming leave',
    fr: 'Prochains congés',
    de: 'Nächster Urlaub',
    es: 'Próximas vacaciones',
  },
  noLeave: {
    en: 'No leave planned in the coming year.',
    fr: "Aucun congé prévu dans l'année à venir.",
    de: 'Kein Urlaub im kommenden Jahr geplant.',
    es: 'No hay vacaciones previstas en el próximo año.',
  },
  notRead: {
    en: 'Leave not read yet: check the configuration.',
    fr: 'Congés pas encore lus : vérifiez la configuration.',
    de: 'Urlaub noch nicht gelesen: Konfiguration prüfen.',
    es: 'Vacaciones aún no leídas: revise la configuración.',
  },
  noEmployee: {
    en: 'No employee configured yet.',
    fr: 'Aucun salarié configuré pour le moment.',
    de: 'Noch kein Mitarbeiter konfiguriert.',
    es: 'Aún no hay ningún empleado configurado.',
  },
};

const DAY_STATES = {
  working: {
    value: { en: 'Working day', fr: 'Jour travaillé', de: 'Arbeitstag', es: 'Día laborable' },
    color: WIDGET_COLORS.NEUTRAL,
  },
  full: {
    value: { en: 'On leave', fr: 'En congé', de: 'Urlaub', es: 'De vacaciones' },
    color: WIDGET_COLORS.SUCCESS,
  },
  morning: {
    value: {
      en: 'Morning off',
      fr: 'Congé le matin',
      de: 'Vormittag frei',
      es: 'Mañana libre',
    },
    color: WIDGET_COLORS.INFO,
  },
  afternoon: {
    value: {
      en: 'Afternoon off',
      fr: "Congé l'après-midi",
      de: 'Nachmittag frei',
      es: 'Tarde libre',
    },
    color: WIDGET_COLORS.INFO,
  },
  holiday: {
    value: { en: 'Public holiday', fr: 'Jour férié', de: 'Feiertag', es: 'Festivo' },
    color: WIDGET_COLORS.PRIMARY,
  },
  rest: {
    value: { en: 'Day off', fr: 'Repos', de: 'Frei', es: 'Día libre' },
    color: WIDGET_COLORS.PRIMARY,
  },
};

function dayState(day) {
  if (day.holiday) {
    return DAY_STATES.holiday;
  }
  if (day.onLeave) {
    return DAY_STATES[day.leavePart];
  }
  return day.scheduled ? DAY_STATES.working : DAY_STATES.rest;
}

function daysBadge(days) {
  return {
    en: `${days} d`,
    fr: `${days} j`,
    de: `${days} T`,
    es: `${days} d`,
  };
}

function leaveItem(period, language) {
  const start = formatDate(period.start, language);
  const title =
    period.start === period.end ? start : `${start} → ${formatDate(period.end, language)}`;
  return {
    title,
    ...(period.type ? { subtitle: period.type } : {}),
    date: period.start,
    badge: { text: daysBadge(period.days), color: WIDGET_COLORS.SUCCESS },
  };
}

function pickEmployee(service, settings) {
  const employees = service.employees();
  return employees.find((employee) => employee.deviceId === settings?.device) ?? employees[0];
}

/** The content of the widget for one employee (exported for the tests). */
export function buildOverview(service, { settings, language }) {
  const employee = pickEmployee(service, settings);
  if (!employee) {
    return { ttl_seconds: 300, components: [{ type: 'text', text: LABELS.noEmployee }] };
  }
  const refreshButton = {
    type: 'button',
    label: LABELS.refresh,
    icon: 'refresh-cw',
    style: 'secondary',
    action: { key: WIDGET_ACTIONS.REFRESH, params: { device: employee.deviceId } },
  };
  if (!service.hasData(employee)) {
    return {
      ttl_seconds: 60,
      components: [{ type: 'text', text: LABELS.notRead }, refreshButton],
    };
  }
  const summary = service.summaryOf(employee);
  const ids = employeeIds(service.gladys, service.config, employee);
  const components = [
    {
      type: 'value',
      label: LABELS.untilNext,
      icon: 'sun',
      // Live tile: follows the published state, no refresh needed.
      device_feature: ids.feature(FEATURES.DAYS_UNTIL_NEXT_LEAVE),
    },
    {
      type: 'status',
      items: [
        { label: LABELS.today, icon: 'calendar', ...dayState(summary.today) },
        { label: LABELS.tomorrow, icon: 'sunrise', ...dayState(summary.tomorrow) },
      ],
    },
  ];
  const upcoming = summary.periods.slice(0, MAX_LISTED_LEAVES);
  if (upcoming.length > 0) {
    components.push({ type: 'text', variant: 'caption', text: LABELS.upcoming });
    components.push({
      type: 'card-list',
      display: 'list',
      items: upcoming.map((period) => leaveItem(period, language)),
    });
  } else {
    components.push({ type: 'text', variant: 'caption', text: LABELS.noLeave });
  }
  components.push(refreshButton);
  // Today/tomorrow change at midnight and with the HR data: the service
  // nudges the widget on every change, the TTL is only a safety net.
  return { ttl_seconds: 900, components };
}

export const WIDGETS = {
  [LEAVE_OVERVIEW_WIDGET]: {
    async get(service, { settings, language }) {
      logger.debug(`onWidgetGet <- ${LEAVE_OVERVIEW_WIDGET}`);
      return buildOverview(service, { settings, language });
    },

    // `params` are the ones declared in the content (never user input).
    async action(service, { actionKey, params }) {
      logger.info(`onWidgetAction <- ${LEAVE_OVERVIEW_WIDGET}.${actionKey}`);
      if (actionKey !== WIDGET_ACTIONS.REFRESH) {
        throw new Error(`Unknown widget action: ${actionKey}`);
      }
      const results = await service.refreshAll({ deviceId: params?.device });
      const failure = results.find((result) => result.error);
      if (failure) {
        return errorMessage(failure.error);
      }
      return {
        en: 'Leave refreshed.',
        fr: 'Congés actualisés.',
        de: 'Urlaub aktualisiert.',
        es: 'Vacaciones actualizadas.',
      };
    },
  },
};

/** Ask the core to re-pull every widget now (rate-limited core-side). */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}
