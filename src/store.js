// -----------------------------------------------------------------------------
// Small persistent memory, in /data (the only writable volume of the
// container: the rootfs is read-only).
//
// It remembers what must survive a restart so the scene triggers fire once,
// and only once:
//   - `known`: the leave ids already seen per device, so `leave_added` fires
//     for a leave created while the container was stopped, but never for the
//     whole calendar after a restart;
//   - `fired`: the reminders already sent (`leave_starting`, `back_to_work`).
//
// Losing the file is harmless: the next read rebuilds a baseline silently.
// -----------------------------------------------------------------------------

import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { createLogger } from '@gladysassistant/integration-sdk';

const logger = createLogger({ name: 'store' });

// Reminders older than this are forgotten (their date is long past).
const FIRED_RETENTION_DAYS = 60;

export function defaultStorePath() {
  return join(process.env.DATA_DIR || '/data', 'state.json');
}

export class Store {
  /** @param {string | null} path JSON file, or null for an in-memory store (tests). */
  constructor(path = null) {
    this.path = path;
    this.data = { known: {}, fired: {} };
  }

  async load() {
    if (!this.path) {
      return;
    }
    try {
      const parsed = JSON.parse(await readFile(this.path, 'utf8'));
      this.data = {
        known: typeof parsed?.known === 'object' && parsed.known ? parsed.known : {},
        fired: typeof parsed?.fired === 'object' && parsed.fired ? parsed.fired : {},
      };
    } catch (err) {
      if (err.code !== 'ENOENT') {
        logger.warn(`State file unreadable, starting afresh: ${err.message}`);
      }
    }
  }

  async save() {
    if (!this.path) {
      return;
    }
    try {
      await mkdir(dirname(this.path), { recursive: true });
      // Write then rename: a crash mid-write never leaves a truncated file.
      const temporary = `${this.path}.tmp`;
      await writeFile(temporary, JSON.stringify(this.data));
      await rename(temporary, this.path);
    } catch (err) {
      logger.warn(`State file not saved: ${err.message}`);
    }
  }

  /** Leave ids already seen for a device, or null before the first read. */
  knownLeaves(deviceId) {
    return Array.isArray(this.data.known[deviceId]) ? new Set(this.data.known[deviceId]) : null;
  }

  setKnownLeaves(deviceId, ids) {
    this.data.known[deviceId] = [...ids];
  }

  hasFired(key) {
    return key in this.data.fired;
  }

  /** Remember a reminder; `date` (YYYY-MM-DD) is the day it is about. */
  markFired(key, date) {
    this.data.fired[key] = date;
  }

  /** Forget the reminders about days long past. */
  prune(today) {
    const limit = new Date(`${today}T00:00:00Z`);
    limit.setUTCDate(limit.getUTCDate() - FIRED_RETENTION_DAYS);
    const oldest = limit.toISOString().slice(0, 10);
    for (const [key, date] of Object.entries(this.data.fired)) {
      if (typeof date !== 'string' || date < oldest) {
        delete this.data.fired[key];
      }
    }
  }
}
