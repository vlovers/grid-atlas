/** One local page for the visual acceptance of a batch. Decisions stay in the browser and are exported as a file.
 *
 * node scripts/media_factory/review-page.mjs <batch folder> <folder with web copies> <out.html>
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { mediaFingerprint } from '../../apps/web/src/components/media/registry.ts';
import { publicationPayload, SEPARATE_CHECKS } from './publication.ts';

const [batch, web, out] = process.argv.slice(2);
const json = name => JSON.parse(readFileSync(path.join(batch, name), 'utf8'));
const { assets } = json('candidates.json'), evidence = new Map(json('evidence.json').entries.map(e => [e.id, e]));
const names = new Map(json('identities.json').subjects.map(s => [`${s.type}:${s.id}`, s.name]));
const e = text => String(text ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const types = { driver: 'Пілоти', constructor: 'Конструктори', circuit: 'Траси', race: 'Гонки й сезони' };
const levels = { A: 'A: сильні докази', B: 'B: власна робота автора', C: 'C: потрібне рішення щодо прав' };
const roles = { portrait: 'Портрет', hero: 'Обкладинка', editorial: 'Редакційне', gallery: 'Галерея', thumbnail: 'Мініатюра' };
const checks = { rights: 'Спірні права', identity: 'Непідтверджена особа', tobacco: 'Тютюновий брендинг' };
const questions = { rights: 'Права дозволяють публікацію', identity: 'Особу підтверджено', tobacco: 'Публікацію з тютюновим брендингом погоджено' };
const kinds = { drivers: 'driver', constructors: 'constructor', circuits: 'circuit', races: 'race' };
const decade = a => a.historical_context.year ? `${Math.floor(a.historical_context.year / 10) * 10}-ті` : 'рік невідомий';
const race = id => names.get(`race:${id}`);
const source = a => /anefo|nationaal archief/i.test(`${a.creator} ${a.attribution} ${a.source_url}`) ? 'Nationaal Archief / Anefo'
  : /flickr\.com/.test(a.source_url) ? 'Flickr' : new URL(a.source_url).hostname.replace(/^www\./, '');
const file = (id, small) => { const p = path.join(web, small && existsSync(path.join(web, 'small', `${id}.webp`)) ? 'small' : '', `${id}.webp`); return e(path.relative(path.dirname(out), p)); };

const card = a => {
  const v = evidence.get(a.id), print = mediaFingerprint(publicationPayload(a, v.web)), key = `${a.subject.type}:${a.subject.id}`;
  const linked = Object.entries(v.links).flatMap(([k, ids]) => k === 'seasons' ? [] : ids.map(i => `${kinds[k]}:${i}`));
  const links = [...linked.map(k => names.get(k) ?? k), ...(v.links.seasons ?? []).map(y => `сезон ${y}`)];
  return `<article data-id="${e(a.id)}" data-print="${print}" data-type="${a.subject.type}" data-entity="${e(key)}" data-entities="${e([...new Set([key, ...linked])].join('|'))}" data-licence="${e(a.license.identifier)}" data-decade="${decade(a)}" data-roles="${v.roles.join('|')}" data-level="${v.evidence_level[0]}" data-checks="${v.checks.join('|')}" data-source="${e(source(a))}">
<a href="${file(a.id)}" target="_blank"><img loading="lazy" src="${file(a.id, true)}" alt="${e(a.alt.uk)}" width="${v.web.width}" height="${v.web.height}"></a>
<h3>${e(names.get(key))} <small>${a.historical_context.year ?? 'рік невідомий'}</small></h3>
<p class="marks">${v.roles.map((r, i) => `<span class="${i ? 'role' : 'role main'}">${roles[r]}</span>`).join('')}${v.cover?.top ? '<span class="top">★ рекомендована обкладинка</span>' : ''}${v.checks.map(c => `<span class="held">${checks[c]}${c === 'tobacco' && v.tobacco_names ? `: ${e(v.tobacco_names)}` : ''}</span>`).join('')}</p>
${v.cover ? `<div class="crop ${v.cover.fit}" role="img" aria-label="Кадр обкладинки" style="background-image:url(&quot;${file(a.id, true)}&quot;);background-position:${v.focus.map(x => `${Math.round(x * 100)}%`).join(' ')}"></div>` : ''}
<div class="caption"><p>${e(a.caption.uk)}</p><p lang="en" class="en">${e(a.caption.en)}</p></div>
<details><summary>Докази прав: ${v.evidence_level}, ${e(a.license.identifier)}</summary><div class="proof"><p><b class="l${v.evidence_level[0]}">${levels[v.evidence_level[0]]} (${v.evidence_level})</b></p><p>Автор: ${e(a.creator)}</p><p>Ліцензія: <a target="_blank" href="${e(a.license.url ?? a.file_page_url)}">${e(a.license.identifier)}</a> · <a target="_blank" href="${e(a.file_page_url)}">сторінка файлу</a>${a.source_url !== a.file_page_url ? ` · <a target="_blank" href="${e(a.source_url)}">першоджерело</a>` : ''}</p><p>${e(a.rights_note)}</p>${v.licence_templates.length ? `<p>Позначки Commons: ${e(v.licence_templates.join(', '))}</p>` : ''}${a.license.restrictions.length ? `<p>${e(a.license.restrictions.join(' '))}</p>` : ''}<p>Особа й подія: ${e(v.identity_check)}</p><p>Опис джерела: ${e(v.commons_description)}</p></div></details>
<details><summary>Зв'язки, alt, файл</summary><p>${e(links.join(' · '))}</p><p><b>Alt:</b> ${e(a.alt.uk)} / <span lang="en">${e(a.alt.en)}</span></p><p>Оригінал ${a.image.width}×${a.image.height}.</p></details>
<div class="v"><label><input type="checkbox" class="seen"> Докази прав переглянуто</label>${v.checks.map(c => `<label class="held"><input type="checkbox" class="check" value="${c}"> ${questions[c]}</label>`).join('')}
<input class="note" aria-label="Причина" placeholder="Причина або примітка"><button class="approve">Підтверджую</button><button class="reject">Відхиляю</button><button class="clear">Скинути</button><p class="message" role="status"></p></div></article>`;
};

const unique = f => [...new Set(assets.map(f))].sort((a, b) => a.localeCompare(b, 'uk'));
const options = pairs => pairs.map(([v, t]) => `<option value="${e(v)}">${e(t)}</option>`).join('');
const select = (id, title, pairs) => `<label>${title}<select id="f-${id}"><option value="">усі</option>${options(pairs)}</select></label>`;
const used = new Map();
for (const a of assets) for (const k of new Set([`${a.subject.type}:${a.subject.id}`, ...Object.entries(evidence.get(a.id).links).flatMap(([n, ids]) => n === 'seasons' ? [] : ids.map(i => `${kinds[n]}:${i}`))])) used.set(k, (used.get(k) ?? 0) + 1);
const entities = Object.entries(types).map(([t, title]) => `<optgroup label="${title}">${options([...used].filter(([k]) => k.startsWith(`${t}:`)).map(([k, n]) => [k, `${(t === 'race' ? race(k.slice(5)) : names.get(k)) ?? k} (${n})`]).sort((x, y) => x[1].localeCompare(y[1], 'uk')))}</optgroup>`).join('');
const labels = { names: { ...Object.fromEntries([...used.keys()].map(k => [k, names.get(k) ?? k])), ...roles, ...levels, ...checks, none: 'Без окремих перевірок' },
  order: { role: Object.keys(roles), level: Object.keys(levels), check: ['none', ...SEPARATE_CHECKS] } };
const style = `:root{color-scheme:light}body{margin:0;background:#f4f1ea;color:#191815;font:15px/1.5 system-ui,sans-serif}header{position:sticky;top:0;z-index:1;background:#191815;color:#f4f1ea;padding:10px 24px}header>div{display:flex;gap:10px 14px;flex-wrap:wrap;align-items:end;margin-bottom:6px}header h1{font-size:17px;margin:0 auto 0 0}
header label{font-size:12px;display:grid}header select{max-width:190px}button,input,select{font:inherit;padding:5px 9px}input[type=checkbox]{width:18px;height:18px;vertical-align:-3px}main{max-width:1560px;margin:auto;padding:12px 24px 60px}h2{margin:32px 0 14px;font-size:21px}.group{font-size:13px;margin-left:10px}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:22px}
[hidden]{display:none!important}article{background:#fff;border:3px solid transparent;padding:12px;display:flex;flex-direction:column}article[data-v=approve]{border-color:#2f7d4f}article[data-v=reject]{border-color:#b3372b;opacity:.65}article img{width:100%;height:230px;object-fit:contain;background:#e6e1d6}
h3{margin:10px 0 4px;font-size:16px}small{font-weight:400;color:#6a655a}p{margin:0 0 8px;overflow-wrap:anywhere}.en{color:#555045}.lA{color:#1f6b40}.lB{color:#7a5a00}.lC{color:#a02c20}details{font-size:13px;margin-bottom:8px}summary{cursor:pointer}.marks{display:flex;gap:6px;flex-wrap:wrap;font-size:12.5px}.marks span{padding:1px 7px;border:1px solid #8d877a;color:#4c473d}.marks .main{background:#191815;color:#fff}.marks .top{color:#1d4f7a;border-color:#1d4f7a}.marks .held,label.held{color:#8a3b00;border-color:#8a3b00}
.crop{background-size:cover;margin-bottom:8px}.crop.wide{aspect-ratio:2.2}.crop.tall{aspect-ratio:.85;width:55%}.v{margin-top:auto;display:flex;gap:6px;flex-wrap:wrap;font-size:14px}.v label{flex:1 1 100%}.v .note{flex:1 1 100%;min-width:0;box-sizing:border-box}.message{flex:1 1 100%;color:#a02c20;margin:0}header .message{color:#ffb9a8}
dialog{width:min(980px,94vw);max-height:90vh;border:0;padding:20px;overflow:auto}dialog::backdrop{background:#000a}.row{display:grid;grid-template-columns:200px 1fr;gap:14px;border-top:1px solid #cfc9bc;padding:12px 0}.row img{width:200px;height:auto}.foot{position:sticky;bottom:-20px;background:#fff;padding:12px 0;display:flex;gap:10px;flex-wrap:wrap;border-top:2px solid #191815}.foot input{flex:1 1 260px}`;
const client = readFileSync(path.join(import.meta.dirname, 'review-client.js'), 'utf8');

writeFileSync(out, `<!DOCTYPE html><html lang="uk"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Приймання фотографій</title><style>${style}</style>
<body data-key="media-review-${e(path.basename(batch))}"><header><div><h1>Приймання: <span id="done"></span></h1><span id="shown"></span><input id="reviewer" placeholder="Ваше ім'я (обов'язково)" aria-label="Ваше ім'я"><button id="batch-open">Пакет із показаних</button><button id="export">Зберегти рішення у файл</button></div>
<div><label>Групувати за<select id="group">${options([['entity', 'сутностями'], ['licence', 'ліцензіями'], ['decade', 'десятиліттями'], ['role', 'ролями'], ['level', 'доказами прав'], ['check', 'окремими перевірками'], ['source', 'джерелами']])}</select></label>
${select('type', 'Розділ', Object.entries(types))}<label>Сутність<select id="f-entity"><option value="">усі</option>${entities}</select></label>${select('licence', 'Ліцензія', unique(a => a.license.identifier).map(x => [x, x]))}${select('decade', 'Десятиліття', unique(decade).map(x => [x, x]))}${select('role', 'Роль', Object.entries(roles))}${select('level', 'Докази', Object.entries(levels))}${select('check', 'Перевірка', [['none', 'без окремої перевірки'], ['any', 'будь-яка окрема'], ...Object.entries(checks)])}${select('decision', 'Рішення', [['open', 'ще немає'], ['approve', 'підтверджено'], ['reject', 'відхилено']])}
<label>Пошук<input id="q" type="search"></label><button id="reset">Скинути фільтри</button></div><p class="message" id="message" role="status"></p></header>
<main id="groups">${assets.map(card).join('\n')}</main>
<dialog id="batch" aria-labelledby="b-title"><h2 id="b-title">Пакетне приймання</h2><p id="b-info"></p><p>Відкрийте докази кожного фото. Лише після цього його можна позначити. Непозначені залишаться без рішення.</p><div id="b-rows"></div><div class="foot"><span id="b-count"></span><input id="b-note" aria-label="Спільна причина" placeholder="Спільна причина: чому прав достатньо"><button id="b-go">Підтвердити позначені</button><button id="b-close">Закрити</button><p class="message" id="b-message" role="status"></p></div></dialog>
<script type="application/json" id="labels">${JSON.stringify(labels).replace(/</g, '\\u003c')}</script><script>${client}</script></body></html>`);
console.log(assets.length, 'cards');
