#!/usr/bin/env node
// Derive search-only input hints from the existing name registry. No prose or
// review status is modified; this does not grant publication/name approval.
import { readFileSync, writeFileSync } from 'node:fs';
const source = JSON.parse(readFileSync('docs/editorial/names/uk-name-table.json', 'utf8'));
const names = Object.fromEntries(source.entries.filter(row => row.review?.status === 'approved')
  .map(row => [row.key, [...new Set([...row.full_forms, ...row.surname_forms])]]));
const path = 'apps/api/src/search-names.json';
const text = JSON.stringify(names, null, 2) + '\n';
if (process.argv.includes('--check')) {
  if (readFileSync(path, 'utf8') !== text) throw new Error('Regenerate API search hints: node scripts/build-search-names.mjs');
} else writeFileSync(path, text);
