/** One local page for the visual acceptance of the library. Decisions stay in the browser and are exported as a file.
 *
 * node scripts/media_factory/review-page.mjs <folder with web copies> <out.html> <part folder>...
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { cards, checks, e, embed, eras, levels, pictures, quality, questions, queue, roles, types } from './cards.mjs';
import { SEPARATE_CHECKS } from './publication.ts';

const [web, out, ...folders] = process.argv.slice(2), { items, names } = cards(web, out, folders);
// the order in which the person meets the pictures: what the site needs most and what is easiest to prove comes first
const total = new Map();
for (const x of items) for (const k of x.entities) total.set(k, (total.get(k) ?? 0) + 1);
for (const x of items) {
  const only = x.entities.some(k => total.get(k) === 1), needed = x.top || x.roles.includes('portrait') || only;
  x.source = String(x.source ?? '');
  x.queue = x.checks.length ? needed ? 6 : 7 : x.top ? 1 : x.roles.includes('portrait') ? 2 : only ? 3 : x.level === 'A' ? 4 : 5;
}
items.sort((a, b) => a.level.localeCompare(b.level) || b.quality - a.quality);

const count = f => { const n = new Map(); for (const x of items) for (const k of [f(x)].flat()) n.set(k, (n.get(k) ?? 0) + 1); return n; };
const options = pairs => pairs.map(([v, t]) => `<option value="${e(v)}">${e(t)}</option>`).join('');
const counted = (table, n) => Object.entries(table).filter(([k]) => n.has(k)).map(([k, t]) => [k, `${t} (${n.get(k)})`]);
const plain = f => [...count(f)].sort((a, b) => b[1] - a[1]).map(([k, n]) => [k, `${k} (${n})`]);
const select = (id, title, pairs) => `<label>${title}<select id="f-${id}"><option value="">усі</option>${options(pairs)}</select></label>`;
const used = count(x => x.entities);
const entities = Object.entries(types).map(([t, title]) => `<optgroup label="${title}">${options([...used].filter(([k]) => k.startsWith(`${t}:`)).map(([k, n]) => [k, `${names.get(k) ?? k} (${n})`]).sort((x, y) => x[1].localeCompare(y[1], 'uk')))}</optgroup>`).join('');
const eraOrder = [...eras.map(([, t]) => t), 'рік невідомий'], eraCount = count(x => x.decade), qualityCount = count(x => String(x.quality));
const labels = { levels, questions, earlier: ['media-review-batch-500', 'media-review-pilot-100'], names: { ...Object.fromEntries([...used.keys()].map(k => [k, names.get(k) ?? k])), ...roles, ...levels, ...checks, ...quality, ...pictures, ...Object.fromEntries(Object.entries(queue).map(([k, t]) => [`n${k}`, t])), A: levels.A, B: levels.B, C: levels.C, none: 'Без окремих перевірок' },
  order: { role: Object.keys(roles), level: Object.keys(levels), check: ['none', ...SEPARATE_CHECKS], quality: ['q3', 'q2', 'q1'], queue: Object.keys(queue).map(k => `n${k}`), picture: Object.keys(pictures), decade: eraOrder } };
const pager = '<div class="pager"><button class="prev">Назад</button><span class="page"></span><button class="next">Далі</button></div>';
const style = `:root{color-scheme:light}body{margin:0;background:#f4f1ea;color:#191815;font:15px/1.5 system-ui,sans-serif}header{position:sticky;top:0;z-index:1;background:#191815;color:#f4f1ea;padding:10px 24px}header>div{display:flex;gap:8px 12px;flex-wrap:wrap;align-items:end;margin-bottom:6px}header h1{font-size:16px;margin:0 auto 0 0}
header label{font-size:12px;display:grid}header select{max-width:176px}button,input,select{font:inherit;padding:5px 9px}input[type=checkbox]{width:18px;height:18px;vertical-align:-3px}main{max-width:1560px;margin:auto;padding:12px 24px 24px}h2{margin:28px 0 14px;font-size:21px}.group{font-size:13px;margin-left:10px}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(320px,100%),1fr));gap:22px}
article{background:#fff;border:3px solid transparent;padding:12px;display:flex;flex-direction:column}article[data-v=approve]{border-color:#2f7d4f}article[data-v=reject]{border-color:#b3372b;opacity:.65}article img{width:100%;height:230px;object-fit:contain;background:#e6e1d6}
h3{margin:10px 0 4px;font-size:16px}small{font-weight:400;color:#6a655a}p{margin:0 0 8px;overflow-wrap:anywhere}.en{color:#555045}.lA{color:#1f6b40}.lB{color:#7a5a00}.lC{color:#a02c20}details{font-size:13px;margin-bottom:8px}summary{cursor:pointer}.marks{display:flex;gap:6px;flex-wrap:wrap;font-size:12.5px}.marks span{padding:1px 7px;border:1px solid #8d877a;color:#4c473d}.marks .main{background:#191815;color:#fff}.marks .top{color:#1d4f7a;border-color:#1d4f7a}.marks .held,label.held{color:#8a3b00;border-color:#8a3b00}
.crop{background-size:cover;margin-bottom:8px}.crop.wide{aspect-ratio:770/414}.crop.tall{aspect-ratio:1.6}.crop.face{aspect-ratio:3/4;width:45%}.v{margin-top:auto;display:flex;gap:6px;flex-wrap:wrap;font-size:14px}.v label{flex:1 1 100%}.v .note{flex:1 1 100%;min-width:0;box-sizing:border-box}.message{flex:1 1 100%;color:#a02c20;margin:0}header .message{color:#ffb9a8}.pager{display:flex;gap:12px;align-items:center;justify-content:center}main+.pager{padding:0 0 48px}
dialog{width:min(980px,94vw);max-height:90vh;border:0;padding:20px;overflow:auto;box-sizing:border-box}dialog::backdrop{background:#000a}.row{display:grid;grid-template-columns:200px 1fr;gap:14px;border-top:1px solid #cfc9bc;padding:12px 0}.row img{width:200px;height:auto}.foot{position:sticky;bottom:-20px;background:#fff;padding:12px 0;display:flex;gap:10px;flex-wrap:wrap;border-top:2px solid #191815}.foot input{flex:1 1 260px}
@media(max-width:700px){header{position:static;padding:10px 14px}main{padding:12px 14px}.row{grid-template-columns:1fr}}`;

writeFileSync(out, `<!DOCTYPE html><html lang="uk"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Приймання фотографій</title><style>${style}</style>
<body data-key="media-review-library"><header><div><h1>Приймання: <span id="done"></span></h1><span id="shown"></span><input id="reviewer" placeholder="Ваше ім'я (обов'язково)" aria-label="Ваше ім'я"><button id="batch-open">Пакет із показаних</button><button id="export">Зберегти рішення у файл</button><button id="import">Відкрити збережене</button><input id="file" type="file" accept=".json,application/json" hidden></div>
<div><label>Групувати за<select id="group">${options([['queue', 'чергою приймання'], ['entity', 'сутностями'], ['picture', 'типом знімка'], ['decade', 'епохами'], ['role', 'призначенням'], ['quality', 'якістю'], ['level', 'доказами прав'], ['licence', 'ліцензіями'], ['check', 'окремими перевірками'], ['source', 'джерелами'], ['part', 'партіями']])}</select></label>
${select('type', 'Розділ', counted(types, count(x => x.type)))}<label>Сутність<select id="f-entity"><option value="">усі</option>${entities}</select></label>${select('decade', 'Епоха', eraOrder.filter(k => eraCount.has(k)).map(k => [k, `${k} (${eraCount.get(k)})`]))}${select('role', 'Призначення', [...counted(roles, count(x => x.roles)), ['top', `★ рекомендовані обкладинки (${items.filter(x => x.top).length})`]])}
${select('quality', 'Якість', [3, 2, 1].filter(q => qualityCount.has(String(q))).map(q => [q, `${quality[`q${q}`].slice(8)} (${qualityCount.get(String(q))})`]))}${select('level', 'Докази прав', counted(levels, count(x => x.level)))}${select('licence', 'Ліцензія', plain(x => x.licence))}${select('check', 'Окрема перевірка', [['none', 'не потрібна'], ['any', 'потрібна будь-яка'], ...counted(checks, count(x => x.checks))])}
${select('queue', 'Черга', counted(queue, count(x => String(x.queue))))}${select('picture', 'Тип знімка', counted(pictures, count(x => x.picture)))}${select('source', 'Джерело', plain(x => x.source_name))}${select('part', 'Партія', [...count(x => x.part)].map(([k, n]) => [k, `${k} (${n})`]))}${select('decision', 'Рішення', [['open', 'ще немає'], ['approve', 'підтверджено'], ['reject', 'відхилено']])}<label>Пошук<input id="q" type="search"></label><button id="reset">Скинути фільтри</button>${pager}</div><p class="message" id="message" role="status"></p></header>
<main id="groups"></main>${pager}
<dialog id="batch" aria-labelledby="b-title"><h2 id="b-title">Пакетне приймання</h2><p id="b-info"></p><p>Відкрийте докази кожного фото. Лише після цього його можна позначити. Непозначені залишаться без рішення.</p><div id="b-rows"></div><div class="foot"><span id="b-count"></span><input id="b-note" aria-label="Спільна причина" placeholder="Спільна причина: чому прав достатньо"><button id="b-go">Підтвердити позначені</button><button id="b-close">Закрити</button><p class="message" id="b-message" role="status"></p></div></dialog>
<script type="application/json" id="labels">${embed(labels)}</script><script type="application/json" id="data">${embed(items)}</script><script>${['decisions-merge.js', 'review-client.js'].map(f => readFileSync(path.join(import.meta.dirname, f), 'utf8')).join('\n')}</script></body></html>`);
console.log(items.length, 'cards');
