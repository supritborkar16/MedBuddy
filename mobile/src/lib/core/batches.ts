/** Batch alerts (ported from the old server's batches.py, deleted in offline Phase 6): does a stored regulator alert name this brand + batch?
 * Exact match only, read from catalogue.db; an alert always carries its source, record id and dataset version. */
import type { BatchAlert, BatchCheck } from '../api';
import type { Db } from '../db/sql.ts';

export const ALERT_FOUND = 'ALERT_FOUND';
export const NO_ALERT = 'NO_ALERT_FOUND_IN_CHECKED_SOURCES';
export const NOT_CHECKED = 'NOT_CHECKED'; // no batch number entered

/** 'dl-24 11' and 'DL2411' are the same printed batch; letters and digits are never altered. */
export const batchKey = (batchNo: string) => batchNo.toUpperCase().replace(/[^A-Z0-9]/g, '');

export async function checkedSources(cat: Db): Promise<BatchCheck['checked_sources']> {
  return cat.all('SELECT source, version FROM dataset_version WHERE id IN '
    + '(SELECT DISTINCT dataset_version_id FROM batch_alert) ORDER BY id');
}

/** `searchName` is the product's normalised brand (matching.normalise). */
export async function checkBatch(cat: Db, searchName: string, batchNo: string | null): Promise<BatchCheck> {
  const key = batchKey(batchNo ?? '');
  const checked_sources = await checkedSources(cat);
  if (!key) return { status: NOT_CHECKED, alerts: [], checked_sources };
  const rows = await cat.all(
    `SELECT a.*, d.version FROM batch_alert a JOIN dataset_version d ON d.id = a.dataset_version_id
     WHERE a.batch_key = ? AND a.search_name = ? ORDER BY a.issued_on IS NULL, a.issued_on DESC, a.id`,
    [key, searchName]);
  const alerts: BatchAlert[] = rows.map((a) => ({
    brand_name: a.brand_name, batch_no: a.batch_no, manufacturer: a.manufacturer, alert_type: a.alert_type,
    reason: a.reason, issued_on: a.issued_on,
    source: { source: a.source, source_record_id: a.source_record_id, dataset_version: a.version,
      review_status: a.review_status },
  }));
  return { status: alerts.length ? ALERT_FOUND : NO_ALERT, alerts, checked_sources };
}
