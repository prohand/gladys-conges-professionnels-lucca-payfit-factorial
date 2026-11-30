// -----------------------------------------------------------------------------
// Entry point of the "Congés professionnels" Gladys integration.
//
// SDK wiring only: the handlers are registered before connect(), and every
// piece of logic lives in src/ (the leave service, the scene actions, the
// widget). The SDK reads GLADYS_HOST_API_URL, GLADYS_INTEGRATION_TOKEN and
// GLADYS_INTEGRATION_SELECTOR from the environment the supervisor provides.
// -----------------------------------------------------------------------------

import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { ACTIONS } from './src/actions.js';
import { normalizeConfig } from './src/config.js';
import { buildDiscoveredDevices } from './src/devices/index.js';
import { SCENE_ACTIONS } from './src/scenes.js';
import { LeaveService } from './src/service.js';
import { Store, defaultStorePath } from './src/store.js';
import { WIDGETS, refreshWidgets } from './src/widgets.js';

const gladys = new GladysIntegration();
const store = new Store(defaultStorePath());
const service = new LeaveService(gladys, { store, onChange: () => refreshWidgets(gladys) });
service.setConfig(normalizeConfig());

async function publishDevices() {
  await gladys.publishDiscoveredDevices(buildDiscoveredDevices(gladys, service.config));
}

// --- Discovery: one device per followed employee -----------------------------
gladys.onScanRequest(async () => {
  logger.info('onScanRequest -> publishing the employee devices');
  await publishDevices();
});

// --- Polling: once a minute per employee device ------------------------------
gladys.onPoll(async (device) => {
  if (!(await service.poll(device.external_id))) {
    logger.debug(`onPoll ignored for ${device.external_id} (not a configured employee)`);
  }
});

// --- Configuration screen buttons --------------------------------------------
for (const [key, handler] of Object.entries(ACTIONS)) {
  gladys.onAction(key, (fields) => handler(service, { fields }));
}

// --- Scene actions ------------------------------------------------------------
for (const [key, handler] of Object.entries(SCENE_ACTIONS)) {
  gladys.onSceneAction(key, (fields) => handler(service, { fields }));
}

// --- Dashboard widget ---------------------------------------------------------
for (const [key, widget] of Object.entries(WIDGETS)) {
  gladys.onWidgetGet(key, (request) => widget.get(service, request));
  gladys.onWidgetAction(key, (actionKey, params, { settings }) =>
    widget.action(service, { actionKey, params, settings }),
  );
}

// --- Configuration updated by the user ---------------------------------------
gladys.onConfigUpdated(async (newConfig) => {
  logger.info('onConfigUpdated -> new configuration received');
  service.setConfig(normalizeConfig(newConfig));
  await publishDevices();
  await service.reportInitialStatus();
  refreshWidgets(gladys);
});

// --- Connection lifecycle ----------------------------------------------------
gladys.on('connected', async () => {
  try {
    service.setConfig(normalizeConfig(await gladys.getConfig()));
    await publishDevices();
    await service.reportInitialStatus();
    refreshWidgets(gladys);
  } catch (err) {
    logger.error('Post-connection initialization failed', err);
    await gladys
      .setConnectionStatus(false, {
        en: 'Initialization failed, check the integration logs.',
        fr: "L'initialisation a échoué, consultez les logs de l'intégration.",
        de: 'Initialisierung fehlgeschlagen, prüfen Sie die Protokolle der Integration.',
        es: 'La inicialización falló, consulte los registros de la integración.',
      })
      .catch(() => {});
  }
});

gladys.handleShutdown((signal) => {
  logger.info(`Received ${signal} -> graceful shutdown`);
});

// --- Startup -----------------------------------------------------------------
logger.info('Starting the Congés professionnels integration...');
await store.load();
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
