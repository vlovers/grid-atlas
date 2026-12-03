import { readFileSync } from 'node:fs';
// Owner policy 2026-12-01: editions are published by the automated gate; no human approval is required.
const release = JSON.parse(readFileSync(new URL('../../apps/web/src/components/editorial/circuit-release.json', import.meta.url), 'utf8'));
export const automatedOnly = release.editions.every(e => e.actor === 'automated' && e.decision === 'automated_verified' && /^[a-f0-9]{64}$/.test(e.content_sha256));
export const isAutomatedEdition = id => release.editions.some(e => e.circuit_id === id && e.actor === 'automated');
