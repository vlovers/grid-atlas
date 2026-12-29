/** What the acceptance pages show about every photograph: words, evidence, links and the fingerprint that the reviewer signs. */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { mediaFingerprint } from '../../apps/web/src/components/media/registry.ts';
import { readLibrary } from './library.mjs';
import { missingFacts, publicationPayload } from './publication.ts';

export const e = text => String(text ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const embed = value => JSON.stringify(value).replace(/</g, '\\u003c');
export const types = { driver: 'Пілоти', constructor: 'Конструктори', circuit: 'Траси', race: 'Гонки й сезони' };
export const levels = { A: 'A: сильні докази', B: 'B: власна робота автора', C: 'C: потрібне рішення щодо прав' };
export const roles = { portrait: 'Портрет', hero: 'Обкладинка', editorial: 'Редакційне', gallery: 'Галерея', thumbnail: 'Мініатюра' };
export const checks = { rights: 'Спірні права', identity: 'Непідтверджена особа', tobacco: 'Тютюновий брендинг' };
export const questions = { rights: 'Права дозволяють публікацію', identity: 'Особу підтверджено', tobacco: 'Публікацію з тютюновим брендингом погоджено' };
export const quality = { q3: 'Якість: висока', q2: 'Якість: добра', q1: 'Якість: архівна, рідкісне' };
export const pictures = { period_race: 'Гоночний вікенд, знімок того часу', period: 'Знімок того часу поза чемпіонатом', career: 'Пілот у роки кар’єри', before_career: 'Пілот до дебюту', after_career: 'Колишній пілот, пізніший знімок', modern_run: 'Сучасний заїзд історичного боліда', exhibit: 'Експонат або стоянка, сучасний знімок', replica: 'Репліка', circuit: 'Траса', undated: 'Рік знімка невідомий' };
export const queue = { 1: '1. Рекомендовані обкладинки без окремих перевірок', 2: '2. Портрети без окремих перевірок', 3: '3. Єдине фото пілота, команди, траси чи гонки', 4: '4. Сильні докази прав', 5: '5. Решта без окремих перевірок', 6: '6. Окрема перевірка: обкладинки, портрети, єдині фото', 7: '7. Окрема перевірка: решта' };
const kinds = { drivers: 'driver', constructors: 'constructor', circuits: 'circuit', races: 'race' };
export const eras = [[1949, 'до 1950'], [1959, '1950-ті'], [1969, '1960-ті'], [1979, '1970-ті'], [1989, '1980-ті'], [1999, '1990-ті'], [2009, '2000-ні'], [2019, '2010-ті'], [2100, '2020-ті']];
export const decade = a => a.historical_context.year ? eras.find(([last]) => a.historical_context.year <= last)[1] : 'рік невідомий';
const origin = a => /anefo|nationaal archief/i.test(`${a.creator} ${a.attribution} ${a.source_url}`) ? 'Nationaal Archief / Anefo'
  : /flickr\.com|flic\.kr/.test(a.source_url) ? 'Flickr' : new URL(a.source_url).hostname.replace(/^www\./, '');

const GAPS = { creator: 'джерело не називає автора', license: 'немає назви або адреси ліцензії' };

export function cards(web, out, folders) {
  const { assets, entries, subjects, part } = readLibrary(folders), evidence = new Map(entries.map(v => [v.id, v]));
  const names = new Map(subjects.map(s => [`${s.type}:${s.id}`, s.name]));
  const file = (id, small) => path.relative(path.dirname(out), path.join(web, small && existsSync(path.join(web, 'small', `${id}.webp`)) ? 'small' : '', `${id}.webp`)).split(path.sep).join('/');
  const items = assets.map(a => {
    const v = evidence.get(a.id), key = `${a.subject.type}:${a.subject.id}`, mp = Math.round(a.image.width * a.image.height / 1e5) / 10;
    const linked = Object.entries(v.links).flatMap(([k, ids]) => k === 'seasons' ? [] : ids.map(i => `${kinds[k]}:${i}`));
    const links = [...linked.map(k => names.get(k) ?? k), ...(v.links.seasons ?? []).map(y => `сезон ${y}`)].join(' · ');
    return { id: a.id, print: mediaFingerprint(publicationPayload(a, v.web)), type: a.subject.type, entity: key, entities: [...new Set([key, ...linked])], year: a.historical_context.year, decade: decade(a), roles: v.roles,
      quality: v.quality?.rating ?? (v.cover?.top ? 3 : 2), mp, level: v.evidence_level[0], tier: v.evidence_level, licence: a.license.identifier, licenceUrl: a.license.url, checks: v.checks, brands: v.tobacco_names, source_name: origin(a), part: part.get(a.id),
      cover: v.cover?.fit ?? null, top: !!v.cover?.top, picture: v.picture, unproven: (v.names_to_check ?? []).map(d => names.get(`driver:${d}`) ?? d).join(', '), frames: (v.folded ?? []).filter(f => f.box).map(f => f.box), focus: v.focus.map(x => `${Math.round(x * 100)}%`).join(' '), file: file(a.id), small: file(a.id, true), w: v.web.width, h: v.web.height, size: `${a.image.width}×${a.image.height}`,
      uk: a.caption.uk, en: a.caption.en, altUk: a.alt.uk, altEn: a.alt.en, creator: a.creator, page: a.file_page_url, origin: a.source_url, rights: a.rights_note, templates: v.licence_templates.join(', '), limits: a.license.restrictions.join(' '),
      seen: v.identity_check, source: v.commons_description, links, template: v.text === 'template', gaps: missingFacts(a, v.web).map(m => GAPS[m.split(':')[0]] ?? m), text: `${a.id} ${a.caption.uk} ${a.caption.en} ${links} ${a.creator}`.toLowerCase() };
  });
  return { items, names, assets, evidence };
}
