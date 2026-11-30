// -----------------------------------------------------------------------------
// Device registry.
//
// This integration has a single device type, the employee leave calendar
// (src/devices/employee.js), published once per employee listed in the
// configuration. These helpers map the configuration to the discovery payload
// and route a device Gladys sends back (poll, scene field) to its employee.
// -----------------------------------------------------------------------------

import { listEmployees } from '../config.js';
import { buildEmployeeDevice, employeeIds } from './employee.js';

/** The discovery payload: one device per followed employee. */
export function buildDiscoveredDevices(gladys, config) {
  return listEmployees(config).map((employee) => buildEmployeeDevice(gladys, config, employee));
}

/** The employee owning a device external_id, or undefined. */
export function findEmployee(gladys, config, deviceExternalId) {
  return listEmployees(config).find(
    (employee) => employeeIds(gladys, config, employee).device === deviceExternalId,
  );
}
