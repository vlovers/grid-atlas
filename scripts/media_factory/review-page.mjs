/** One local page for the visual acceptance of a batch. Decisions stay in the browser and are exported as a file.
 *
 * node scripts/media_factory/review-page.mjs <batch folder> <folder with web copies> <out.html>
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { mediaFingerprint } from '../../apps/web/src/components/media/registry.ts';
import { publicationPayload } from './publication.ts';

const [batch, web, out] = process.argv.slice(2);
const json = name => JSON.parse(readFileSync(path.join(batch, name), 'utf8'));
const { assets } = json('candidates.json'), evidence = new Map(json('evidence.json').entries.map(e => [e.id, e]));
const names = new Map(json('identities.json').subjects.map(s => [`${s.type}:${s.id}`, s.name]));
const e = text => String(text ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const groups = { driver: 'Пілоти', constructor: 'Конструктори', circuit: 'Траси', race: 'Гонки й сезони' };
const level = { A: 'сильні докази', B: 'власна робота автора', C: 'потрібне рішення щодо прав' };
const kinds = { drivers: 'driver', constructors: 'constructor', circuits: 'circuit', races: 'race' };

const card = a => {
  const v = evidence.get(a.id), print = mediaFingerprint(publicationPayload(a, v.web)), file = path.relative(path.dirname(out), path.join(web, `${a.id}.webp`));
  const links = Object.entries(v.links).flatMap(([k, ids]) => ids.map(i => k === 'seasons' ? `сезон ${i}` : names.get(`${kinds[k]}:${i}`) ?? i));
  return `<article data-id="${e(a.id)}" data-print="${print}" data-level="${v.evidence_level[0]}" data-tobacco="${v.tobacco_branding ? 1 : 0}" data-cover="${v.cover ? v.cover.top ? 2 : 1 : 0}">
<a href="${e(file)}" target="_blank"><img loading="lazy" src="${e(file)}" alt="${e(a.alt.uk)}" width="${v.web.width}" height="${v.web.height}"></a>
<h3>${e(names.get(`${a.subject.type}:${a.subject.id}`))} <small>${a.historical_context.year ?? 'рік невідомий'}</small></h3>
${v.tobacco_branding || v.cover ? `<p class="marks">${v.cover ? `<span class="cover">Обкладинка: ${v.cover.fit === 'wide' ? 'широка' : 'вертикальна'}${v.cover.top ? ', рекомендую' : ''}</span>` : ''}${v.tobacco_branding ? `<span class="tobacco">Тютюн: ${e(v.tobacco_names ?? 'так')}</span>` : ''}</p>` : ''}
${v.cover ? `<div class="crop ${v.cover.fit}" role="img" aria-label="Кадр обкладинки" style="background-image:url(&quot;${e(file)}&quot;);background-position:${v.focus.map(x => `${Math.round(x * 100)}%`).join(' ')}"></div>` : ''}
<p>${e(a.caption.uk)}</p><p lang="en" class="en">${e(a.caption.en)}</p>
<p class="rights"><b class="l${v.evidence_level[0]}">${v.evidence_level} · ${level[v.evidence_level[0]]}</b> ${e(a.creator)} · <a href="${e(a.license.url ?? a.file_page_url)}">${e(a.license.identifier)}</a> · <a href="${e(a.file_page_url)}">Commons</a>${a.source_url !== a.file_page_url ? ` · <a href="${e(a.source_url)}">джерело</a>` : ''}</p>
<details><summary>Перевірка й зв'язки</summary><p>${e(v.identity_check)}</p><p>${e(links.join(' · '))}</p><p><b>Alt:</b> ${e(a.alt.uk)} / <span lang="en">${e(a.alt.en)}</span></p><p>${e(a.rights_note)}</p><p>Оригінал ${a.image.width}×${a.image.height}. ${e(a.license.restrictions.join(' '))}</p></details>
<div class="v"><button data-v="approve">Підтверджую</button><button data-v="reject">Відхиляю</button><input aria-label="Причина" placeholder="Причина або примітка"></div></article>`;
};
writeFileSync(out, `<!DOCTYPE html><html lang="uk"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Приймання фотографій</title>
<style>:root{color-scheme:light}body{margin:0;background:#f4f1ea;color:#191815;font:15px/1.5 system-ui,sans-serif}header{position:sticky;top:0;z-index:1;background:#191815;color:#f4f1ea;padding:12px 24px;display:flex;gap:16px;flex-wrap:wrap;align-items:center}
header h1{font-size:17px;margin:0 auto 0 0}header input,header button,header select{font:inherit;padding:6px 10px}main{max-width:1500px;margin:auto;padding:24px}h2{margin:40px 0 16px}section>div{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:24px}
[hidden]{display:none!important}article{background:#fff;border:3px solid transparent;padding:12px;display:flex;flex-direction:column}article[data-v=approve]{border-color:#2f7d4f}article[data-v=reject]{border-color:#b3372b;opacity:.65}article img{width:100%;height:230px;object-fit:contain;background:#e6e1d6}
h3{margin:10px 0 4px;font-size:16px}small{font-weight:400;color:#6a655a}p{margin:0 0 8px}.en{color:#555045}.rights{font-size:13px}.lA{color:#1f6b40}.lB{color:#7a5a00}.lC{color:#a02c20}details{font-size:13px;margin-bottom:8px}.marks{display:flex;gap:6px;flex-wrap:wrap;font-size:13px}.marks span{padding:2px 8px;border:1px solid}.tobacco{color:#8a3b00}.cover{color:#1d4f7a}.crop{background-size:cover;margin-bottom:8px}.crop.wide{aspect-ratio:2.2}.crop.tall{aspect-ratio:.85;width:55%}.v{margin-top:auto;display:flex;gap:6px;flex-wrap:wrap}.v input{flex:1 1 120px;min-width:0}button,input{font:inherit;padding:5px 9px}</style>
<header><h1>Приймання: ${assets.length} кандидатів, <span id="n">0</span> рішень</h1><select id="f" aria-label="Показати"><option value="">Усі рівні доказів<option value="A">Лише A<option value="B">Лише B<option value="C">Лише C<option value="cover">Обкладинки<option value="top">Рекомендовані обкладинки<option value="tobacco">Із тютюновим брендингом<option value="clean">Без тютюнового брендингу<option value="open">Без рішення</select>
<input id="r" placeholder="Ваше ім'я (обов'язково)" aria-label="Ваше ім'я"><button id="x">Зберегти рішення у файл</button></header><main>
${Object.entries(groups).map(([t, title]) => { const list = assets.filter(a => a.subject.type === t); return list.length ? `<section><h2>${title}: ${list.length}</h2><div>${list.map(card).join('\n')}</div></section>` : ''; }).join('\n')}</main>
<script>const K='media-review-${e(path.basename(batch))}',S=JSON.parse(localStorage.getItem(K)||'{}'),A=[...document.querySelectorAll('article')],n=document.getElementById('n'),r=document.getElementById('r');r.value=S.reviewer||'';S.d=S.d||{};
function save(){S.reviewer=r.value;localStorage.setItem(K,JSON.stringify(S));n.textContent=Object.values(S.d).filter(d=>d.verdict).length}
for(const a of A){const d=S.d[a.dataset.id]||{},i=a.querySelector('input');if(d.fingerprint===a.dataset.print){if(d.verdict)a.dataset.v=d.verdict;i.value=d.note||''}else delete S.d[a.dataset.id];
const set=v=>{S.d[a.dataset.id]={verdict:v,note:i.value,fingerprint:a.dataset.print};if(v)a.dataset.v=v;save()};a.querySelectorAll('button').forEach(b=>b.onclick=()=>set(b.dataset.v));i.oninput=()=>set(a.dataset.v||'')}
r.oninput=save;save();document.getElementById('f').onchange=e=>{const v=e.target.value;A.forEach(a=>a.hidden=!!v&&!(v==='cover'?+a.dataset.cover:v==='top'?a.dataset.cover==='2':v==='tobacco'?a.dataset.tobacco==='1':v==='clean'?a.dataset.tobacco==='0':v==='open'?!a.dataset.v:a.dataset.level===v))};
document.getElementById('x').onclick=()=>{const d=Object.fromEntries(Object.entries(S.d).filter(([,v])=>v.verdict)),miss=Object.values(d).filter(v=>v.verdict==='approve'&&!v.note.trim()).length;
if(!r.value.trim())return alert("Впишіть своє ім'я: рішення підписує людина.");if(miss)return alert('Підтверджень без причини: '+miss+'. Напишіть, чому права достатні.');
const b=new Blob([JSON.stringify({reviewer:r.value.trim(),reviewed_on:new Date().toISOString().slice(0,10),decisions:d},null,1)],{type:'application/json'}),l=document.createElement('a');l.href=URL.createObjectURL(b);l.download='decisions.json';l.click()}</script></html>`);
console.log(assets.length, 'cards');
