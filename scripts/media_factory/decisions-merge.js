/* Shared by both acceptance pages: what a saved file of decisions may bring back. Classic script, no imports. */
globalThis.mergeDecisions = function mergeDecisions(own, file, items, reviewer) {
  if (!file || typeof file !== 'object' || !file.decisions || typeof file.decisions !== 'object' || Array.isArray(file.decisions)) throw new Error('це не файл рішень');
  // one signature covers one person's decisions only
  if (reviewer.trim() && file.reviewer && file.reviewer.trim() !== reviewer.trim()) throw new Error(`рішення у файлі підписала інша людина: ${file.reviewer}. Відкрийте файл у чистому браузері або вкажіть те саме ім'я`);
  const byId = new Map(items.map(x => [x.id, x])), merged = { ...own }, report = { added: 0, same: 0, different: 0, stale: [], invalid: [], elsewhere: 0 };
  for (const [id, d] of Object.entries(file.decisions)) {
    const x = byId.get(id), sound = d && ['approve', 'reject'].includes(d.verdict) && typeof d.fingerprint === 'string'
      && (d.verdict === 'reject' || d.evidence_reviewed === true && typeof d.note === 'string' && d.note.trim() && (!x || !x.gaps.length && x.checks.every(c => (d.resolved || []).includes(c)) && !(x.checks.length && d.batch)));
    if (!sound) report.invalid.push(id);
    else if (x && x.print !== d.fingerprint) report.stale.push(id);
    // what was decided here is newer than a file and stays
    else if (own[id]?.verdict) report[own[id].verdict === d.verdict ? 'same' : 'different'] += 1;
    else { merged[id] = d; report[x ? 'added' : 'elsewhere'] += 1; }
  }
  return { merged, report, text: [`Додано рішень: ${report.added}`, report.same && `такі самі вже були: ${report.same}`, report.different && `тут є інше рішення, його залишено: ${report.different}`, report.stale.length && `запис змінився, потрібне нове рішення: ${report.stale.length}`,
    report.invalid.length && `неповні рішення пропущено: ${report.invalid.length}`, report.elsewhere && `рішення про інші фото медіатеки: ${report.elsewhere}`].filter(Boolean).join('. ') + '.' };
};
