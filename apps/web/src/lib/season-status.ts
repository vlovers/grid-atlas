/** Standings carry audited per-release finality; the calendar year is only a missing-data fallback. */
export function seasonIsProvisional(year: number, rows: readonly { classification_status: string }[]): boolean {
  return rows.length ? rows.some(row => row.classification_status !== 'source_reported_final') : year >= 2026;
}
