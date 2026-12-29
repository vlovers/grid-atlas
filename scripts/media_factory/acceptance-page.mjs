/** The queue of photographs that the site needs first: recommended covers and portraits without a separate question.
 *  One photograph at a time, in the frame of the page where it will stand. Decisions share the store and the format of review-page.mjs.
 *
 * node scripts/media_factory/acceptance-page.mjs <folder with web copies> <out.html> <f1db.zip> <part folder>...
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { cards, e, embed, levels, pictures } from './cards.mjs';
import { f1dbRows } from './identities.mjs';
import { isPriority, NEXT, placesOf, siteOrder, sitePlaces } from './placement.mjs';

const [web, out, archive, ...folders] = process.argv.slice(2), { items, assets, evidence } = cards(web, out, folders), site = sitePlaces();
const byId = new Map(items.map(x => [x.id, x])), rounds = new Map(f1dbRows(archive, 'races').map(r => [String(r.id), r]));
// the names that people use, not the official ones
const common = Object.fromEntries(['driver', 'constructor', 'circuit'].map(t => [t, new Map(f1dbRows(archive, `${t}s`).map(r => [r.id, r.name]))])), prix = new Map(f1dbRows(archive, 'grands-prix').map(r => [r.id, r.fullName]));
const called = (type, id) => type === 'race' ? `${prix.get(rounds.get(id).grandPrixId)} ${rounds.get(id).year}` : common[type].get(id);
const proof = { A1: 'Фото оприлюднив архів, що зберігає оригінал.', A2: 'Є письмовий дозвіл автора, зафіксований у Commons.', A3: 'Ліцензію Flickr підтвердила перевірка Commons.', B1: 'Автор сам завантажив власну роботу.', B2: 'Автор заявляє власну роботу, але фото старе: варто перевірити, чи він справді його зробив.' };
const wanted = siteOrder(assets.filter(a => isPriority(evidence.get(a.id))), evidence), position = new Map();
const kind = { photograph: ['Фотографія', 'Photograph'], portrait: ['Портрет', 'Portrait'] };
const list = wanted.map(a => {
  const x = byId.get(a.id), key = x.entity, at = placesOf(a, site.sequences), n = position.get(key) ?? 0;
  position.set(key, n + 1);
  const group = at.some(p => p.frame.startsWith('home') && p.frame !== 'home-season') ? 'home' : at[0] === NEXT[a.subject.type] ? 'more' : n ? 'race' : a.subject.type;
  return { ...x, order: n, group, focus: evidence.get(a.id).focus, w: evidence.get(a.id).web.width, h: evidence.get(a.id).web.height, kind: kind[a.kind], credit: a.attribution };
});
const groups = { home: 'Головна сторінка', constructor: 'Обкладинки команд', circuit: 'Обкладинки трас', race: 'Обкладинки гонок, сезонів та історій', driver: 'Обкладинки пілотів', more: 'Другі й наступні фото' };
const order = Object.keys(groups);
list.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group));
const labels = { names: Object.fromEntries([...new Set(list.map(x => x.entity))].map(k => [k, called(...k.split(/:(.*)/s))])), levels, proof, pictures, groups, frames: site.frames, sequences: site.sequences, next: NEXT };
const style = `:root{color-scheme:light;--ink:#17161a;--muted:#5c5a55;--line:#d9d5cb;--red:#b8191f;--ok:#2f7d4f}*{box-sizing:border-box}body{margin:0;background:#f4f1ea;color:var(--ink);font:15px/1.5 system-ui,sans-serif}
header{position:sticky;top:0;z-index:2;background:var(--ink);color:#f4f1ea;padding:8px 20px;display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center}header h1{font-size:16px;margin:0}header .bar{flex:1 1 160px;height:8px;background:#48464c;display:flex}header .bar i{background:#6cc08d}header .bar i+i{background:#d9705f}
button,input,select{font:inherit;padding:6px 11px}button{cursor:pointer;background:#fff;border:1px solid #9b968a;color:var(--ink)}button:disabled{opacity:.45;cursor:default}button[aria-pressed=true]{background:var(--ink);color:#fff}:focus-visible{outline:3px solid #2a6fdb;outline-offset:2px}
main{display:grid;grid-template-columns:minmax(0,1fr) 430px;gap:24px;padding:16px 20px;max-width:1700px;margin:auto;align-items:start}.stage{background:#fafaf7;border:1px solid var(--line);padding:14px}.tools{display:flex;gap:8px 16px;flex-wrap:wrap;margin-bottom:12px;align-items:center}.tools span{display:flex;gap:0}.places{flex-wrap:wrap;gap:6px!important}
#view{overflow:hidden;min-height:240px}.shot{margin:0 auto;background:#fafaf7}.shot figure{margin:0}.shot .box{border-top:2px solid var(--red);background:#efede8}.shot img{display:block;width:100%;height:auto}.shot.cut{overflow:hidden}.shot.focus{overflow:hidden}.shot.focus img{height:100%;object-fit:cover}.shot.focus figure,.shot.focus .box{height:100%}.shot.focus figcaption{display:none}
figcaption{padding:12px 0}figcaption p{margin:0 0 6px}figcaption .k{font-size:14px;color:var(--muted)}figcaption .c{font-weight:700;font-size:19px;line-height:1.45}.small figcaption .c{font-size:14px}
aside{background:#fff;border:4px solid transparent;padding:14px 16px 0;position:sticky;top:62px;max-height:calc(100vh - 74px);overflow:auto}.decide{position:sticky;bottom:0;background:#fff;border-top:2px solid var(--ink);margin:10px -16px 0;padding:8px 16px 10px}aside[data-v=approve]{border-color:var(--ok)}aside[data-v=reject]{border-color:#b3372b}aside h2{margin:0;font-size:21px;line-height:1.25}aside h3{font-size:14px;margin:14px 0 3px;color:var(--muted);font-weight:600}aside p{margin:0 0 5px;overflow-wrap:anywhere}.where li{margin-bottom:2px}.where{margin:0;padding-left:18px}.lA{color:#1f6b40}.lB{color:#7a5a00}.lC{color:#a02c20}
.reasons{display:flex;flex-direction:column;gap:5px}.reasons button{text-align:left;font-size:14px}.act{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}.act .yes{background:var(--ok);border-color:var(--ok);color:#fff;font-weight:600}.act .no{border-color:#b3372b;color:#a02c20}#note{width:100%;margin-top:6px}#msg{color:#a02c20;margin:6px 0 0}#msg:empty{display:none}label.seen{display:block;padding:8px 10px;border:1px solid var(--line);margin:0 0 6px}label.seen input{width:18px;height:18px;vertical-align:-3px}kbd{font:12px ui-monospace,monospace;border:1px solid #9b968a;padding:0 4px;color:inherit}
footer{padding:0 20px 30px;max-width:1700px;margin:auto}.strip{display:flex;gap:6px;overflow-x:auto;padding:6px 2px}.strip button{padding:0;border:3px solid transparent;flex:0 0 auto;background:none}.strip img{display:block;height:64px;width:auto;max-width:120px;object-fit:cover}.strip [data-v=approve]{border-color:var(--ok)}.strip [data-v=reject]{border-color:#b3372b}.strip [aria-current=true]{outline:3px solid #2a6fdb}
@media(max-width:1000px){main{grid-template-columns:minmax(0,1fr);padding:12px}header{position:static}aside{position:static;max-height:none}}`;
writeFileSync(out, `<!DOCTYPE html><html lang="uk"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Приймання: ${list.length} пріоритетних фото</title><style>${style}</style>
<body data-key="media-review-library"><header><h1 id="done"></h1><div class="bar" aria-hidden="true"><i id="yes"></i><i id="no"></i></div><label>Ваше ім'я <input id="reviewer" size="16"></label><button id="export">Зберегти у файл</button><button id="import">Відкрити збережене</button><input id="file" type="file" accept=".json,application/json" hidden></header>
<main><section class="stage" aria-label="Фото на сайті"><div class="tools"><select id="group" aria-label="Розділ черги"><option value="">Уся черга</option>${Object.entries(groups).map(([k, t]) => `<option value="${k}">${e(t)} (${list.filter(x => x.group === k).length})</option>`).join('')}</select><select id="state" aria-label="Стан рішення"><option value="">Усі</option><option value="open">Без рішення</option><option value="later">Відкладені</option><option value="changed">Змінені після рішення</option><option value="approve">Підтверджені</option><option value="reject">Відхилені</option></select>
<span><button id="wide" aria-pressed="true">Комп'ютер</button><button id="phone" aria-pressed="false">Телефон</button></span><span><button id="uk" aria-pressed="true">УКР</button><button id="en" aria-pressed="false">ENG</button></span></div><div class="tools"><span class="places" id="places"></span></div><p id="about"></p><div id="view"></div></section>
<aside id="card" aria-live="polite"></aside></main><footer><div class="strip" id="strip"></div><p>Клавіші: <kbd>E</kbd> докази переглянуто, <kbd>1</kbd>–<kbd>4</kbd> причина, <kbd>A</kbd> підтвердити, <kbd>R</kbd> відхилити, <kbd>S</kbd> відкласти, <kbd>Z</kbd> скасувати останнє, <kbd>←</kbd> <kbd>→</kbd> перейти. Прогрес зберігається в цьому браузері після кожної дії. Файл потрібен для публікації та як резервна копія.</p></footer>
<script type="application/json" id="labels">${embed(labels)}</script><script type="application/json" id="data">${embed(list)}</script><script>${['decisions-merge.js', 'acceptance-client.js'].map(f => readFileSync(path.join(import.meta.dirname, f), 'utf8')).join('\n')}</script></body></html>`);
console.log(list.length, 'photographs:', order.map(g => `${g} ${list.filter(x => x.group === g).length}`).join(', '));
