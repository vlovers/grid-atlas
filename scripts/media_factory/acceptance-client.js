/* Runs inside the queue of priority photographs. The person decides; the page only shows, remembers and checks that nothing was skipped. */
(() => {
  const $ = id => document.getElementById(id), read = id => JSON.parse($(id).textContent), L = read('labels'), items = read('data'), KEY = document.body.dataset.key, HERE = `${KEY}-queue`;
  const byId = new Map(items.map(x => [x.id, x]));
  const el = (tag, props = {}, ...children) => { const n = Object.assign(document.createElement(tag), props); n.append(...children.filter(c => c !== null && c !== undefined && c !== '' && c !== false)); return n; };
  const link = (href, text) => el('a', { href, target: '_blank', rel: 'noreferrer' }, text);
  let broken = false;
  const load = key => { try { return JSON.parse(localStorage.getItem(key) || '{}'); } catch { broken = true; return {}; } };
  const put = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { broken = true; } };
  // the store is shared with the page of the whole library; decisions about other pictures stay as they are
  const state = load(KEY), here = { device: 'wide', lang: 'uk', later: {}, saved: 0, ...load(HERE) };
  state.d = state.d || {};
  // a changed record needs a new decision; the earlier reason is kept as a hint, the proof has to be read again
  const again = (id, d) => { here.later[id] = { note: d.note || '', evidence_reviewed: false, changed: true }; };
  let stale = 0;
  for (const x of items) if (state.d[x.id] && state.d[x.id].fingerprint !== x.print) { again(x.id, state.d[x.id]); delete state.d[x.id]; stale += 1; }
  const verdict = x => state.d[x.id]?.verdict || '', decided = () => items.filter(x => verdict(x));
  let shown = [], now = 0, place = 0, focus = true, last = null;

  /** The places as they are after the decisions so far: a rejected cover gives its place to the next picture. */
  function placesOf(x) {
    const before = items.filter(y => y.entity === x.entity && y.order < x.order && verdict(y) !== 'reject').length, list = before ? x.next : x.first;
    const season = x.season && !before && !items.some(y => y.season === x.season && y.round < x.round && verdict(y) !== 'reject') ? [{ frame: 'season-cover', where: `обкладинка сезону ${x.season}` }] : [];
    return [...list, ...season];
  }
  function save() {
    state.reviewer = $('reviewer').value;
    put(KEY, state); put(HERE, here);
    const all = decided(), yes = all.filter(x => verdict(x) === 'approve').length;
    $('done').textContent = `${all.length} з ${items.length}: ${yes} підтверджено, ${all.length - yes} відхилено`;
    $('yes').style.width = `${yes / items.length * 100}%`; $('no').style.width = `${(all.length - yes) / items.length * 100}%`;
    $('export').textContent = all.length > here.saved ? `Зберегти у файл (+${all.length - here.saved})` : 'Зберегти у файл';
  }

  function stage(x) {
    const list = placesOf(x);
    place = Math.min(place, list.length - 1);
    $('places').replaceChildren(...list.map((p, i) => { const b = el('button', { onclick: () => { place = i; stage(x); } }, p.where); b.setAttribute('aria-pressed', i === place); return b; }));
    const [width, ratio] = L.frames[list[place].frame][here.device], view = $('view'), uk = here.lang === 'uk', full = width * x.h / x.w, cut = ratio && full > width / ratio + 1;
    const box = el('div', { className: `shot ${ratio ? focus ? 'focus' : 'cut' : ''} ${width < 300 ? 'small' : ''}` });
    box.style.width = `${width}px`;
    if (ratio) box.style.height = `${width / ratio}px`;
    const img = el('img', { src: x.file, alt: uk ? x.altUk : x.altEn, width: x.w, height: x.h });
    img.style.objectPosition = x.focus.map(v => `${v * 100}%`).join(' ');
    box.append(el('figure', {}, el('div', { className: 'box' }, img), el('figcaption', {}, el('p', { className: 'k' }, `${x.kind[uk ? 0 : 1]}${x.year ? ` / ${x.year}` : ''}`), el('p', { className: 'c', lang: here.lang }, uk ? x.uk : x.en), el('p', { className: 'k' }, `${x.credit || ''} · ${x.licence || ''}`))));
    view.replaceChildren(box);
    // small cards of the home page are enlarged up to twice, large covers are reduced to the width of the window
    const zoom = Math.min(width < 300 ? 2 : 1, view.clientWidth / width);
    box.style.zoom = zoom;
    const size = `Рамка ${width} × ${Math.round(width / (ratio || 1))}: `;
    $('about').replaceChildren(!ratio ? `Ширина ${width}: сайт показує фото повністю. ` : focus ? `${size}кадр навколо точки фокуса, як у локальному preview. ` : cut ? `${size}фото від верхнього краю, низ (${Math.round((1 - width / ratio / full) * 100)}% висоти) не видно. ` : `${size}фото видно повністю, решту займає підпис. `, zoom < 1 ? `Масштаб ${Math.round(zoom * 100)}%. ` : zoom > 1 ? `Збільшено в ${zoom.toFixed(1)} раза. ` : '');
    if (ratio) { const b = el('button', { onclick: () => { focus = !focus; stage(x); } }, focus ? 'Показати без фокуса, як у гілці V2.1' : 'Показати з фокусом, як у preview'); $('about').append(b); }
  }

  const reasons = x => ['Сторінку файлу переглянуто: автор і ліцензія збігаються із записом',
    ...(x.tier === 'A1' ? ['Фото під цією ліцензією оприлюднив архів, що зберігає оригінал'] : x.tier === 'A2' ? ['Є письмовий дозвіл автора, зафіксований у Commons'] : x.tier === 'A3' ? ['Ліцензію Flickr підтверджено перевіркою на Commons'] : x.level === 'B' ? ['Автор сам завантажив фото під цією ліцензією'] : [])];
  const refusals = ['Права не переконують', 'Не та особа або подія', 'Знімок слабкий для цього місця'];
  function card(x) {
    const d = state.d[x.id] || here.later[x.id] || {}, seen = el('input', { type: 'checkbox', id: 'seen', checked: !!d.evidence_reviewed }), note = el('input', { id: 'note', value: d.note || '', placeholder: 'Причина рішення' });
    note.setAttribute('aria-label', 'Причина рішення');
    const undo = () => { if (verdict(x) === 'approve' && (!seen.checked || !note.value.trim())) { delete state.d[x.id]; $('card').dataset.v = ''; } else if (state.d[x.id]) Object.assign(state.d[x.id], { note: note.value, evidence_reviewed: seen.checked }); else here.later[x.id] = { ...here.later[x.id], note: note.value, evidence_reviewed: seen.checked }; save(); };
    seen.onchange = undo; note.onchange = undo;
    note.onkeydown = event => { if (event.key === 'Enter') { event.preventDefault(); decide('approve'); } };
    $('card').dataset.v = verdict(x); $('card').dataset.id = x.id;
    $('card').replaceChildren(el('p', {}, `${now + 1} з ${shown.length} · ${L.groups[x.group]}${here.later[x.id]?.later ? ' · відкладено' : ''}${here.later[x.id]?.changed ? ' · запис змінився після рішення' : ''}`), el('h2', {}, L.names[x.entity]), el('p', {}, `${x.year || 'рік невідомий'} · ${L.pictures[x.picture]}`), x.unproven && el('p', { className: 'lB' }, `Українське ім'я перевірити: ${x.unproven}`),
      el('h3', {}, 'Місце на сайті'), el('ul', { className: 'where' }, ...placesOf(x).map(p => el('li', {}, p.where)), el('li', {}, 'загальна медіатека')),
      el('h3', {}, 'Джерело, ліцензія, докази'), el('p', {}, el('b', { className: `l${x.level}` }, `${L.levels[x.level]} (${x.tier})`)), el('p', {}, 'Автор: ', x.creator || 'джерело не називає'),
      el('p', {}, 'Ліцензія: ', x.licenceUrl ? link(x.licenceUrl, x.licence) : x.licence || 'не вказано'), el('p', {}, link(x.page, 'Сторінка файлу'), x.origin !== x.page && ' · ', x.origin !== x.page && link(x.origin, 'Першоджерело')), el('p', {}, L.proof[x.tier]), x.limits && el('p', {}, x.limits.startsWith('Share-alike') ? 'Умова: змінена версія лишається під тією самою ліцензією.' : x.limits), x.templates && el('p', {}, `Позначки джерела: ${x.templates}`),
      el('h3', {}, 'Підпис'), el('p', {}, x.uk), el('p', { lang: 'en' }, x.en), el('p', {}, el('small', {}, x.links)),
      el('details', {}, el('summary', {}, 'Опис джерела та звірка особи'), el('p', {}, x.source), el('p', {}, x.seen), el('p', { lang: 'en' }, x.rights)),
      el('div', { className: 'decide' }, el('label', { className: 'seen' }, seen, ' Докази прав, особу й подію переглянуто ', el('kbd', {}, 'E')),
      el('div', { className: 'reasons' }, ...reasons(x).map((t, i) => el('button', { onclick: () => reason(i) }, el('kbd', {}, String(i + 1)), ` ${t}`))), note,
      el('div', { className: 'act' }, el('button', { className: 'yes', onclick: () => decide('approve'), disabled: x.gaps.length > 0 }, 'Підтверджую ', el('kbd', {}, 'A')), el('button', { onclick: later }, 'Відкласти ', el('kbd', {}, 'S')), verdict(x) && el('button', { onclick: () => { delete state.d[x.id]; save(); draw(); } }, 'Зняти рішення')),
      el('div', { className: 'act' }, ...refusals.map(t => el('button', { className: 'no', onclick: () => { note.value = t; decide('reject'); } }, t))),
      el('p', { id: 'msg', role: 'status' }, x.gaps.length ? `Підтвердити не можна: ${x.gaps.join('; ')}. Фото можна відкласти або відхилити.` : '')));
    $('card').scrollTop = 0;
  }
  const reason = i => { const t = reasons(shown[now])[i]; if (t) { $('note').value = t; $('note').onchange(); } };
  function decide(v) {
    const x = shown[now], note = $('note').value.trim(), seen = $('seen').checked;
    const gaps = v === 'approve' ? [...x.gaps, !seen && 'позначте, що докази переглянуто (E)', !note && 'виберіть або напишіть причину (1–4)'].filter(Boolean) : [];
    if (gaps.length) { $('msg').textContent = `Ще потрібно: ${gaps.join('; ')}.`; return; }
    last = { id: x.id, d: state.d[x.id], later: here.later[x.id] };
    state.d[x.id] = { verdict: v, note, fingerprint: x.print, evidence_reviewed: seen, resolved: [], batch: null };
    delete here.later[x.id]; advance();
  }
  function later() { const x = shown[now]; here.later[x.id] = { note: $('note').value, evidence_reviewed: $('seen').checked, later: true }; advance(); }
  /** To the next picture without a decision; with a filter that hides the decided one, the next takes its place. */
  function advance() {
    const id = shown[now].id, rest = [...shown.slice(now + 1), ...shown.slice(0, now)].find(x => !verdict(x) && !here.later[x.id]?.later) ?? shown[now + 1];
    save(); arrange(rest?.id ?? id);
  }
  function go(step) { if (shown.length) { now = Math.min(shown.length - 1, Math.max(0, now + step)); place = 0; draw(); } }
  function draw() {
    const x = shown[now];
    if (!x) { $('view').replaceChildren(el('p', {}, 'Тут порожньо. Виберіть інший розділ або стан.')); $('card').replaceChildren(); $('places').replaceChildren(); $('about').textContent = ''; $('strip').replaceChildren(); return; }
    here.id = x.id; put(HERE, here);
    stage(x); card(x);
    const from = Math.max(0, now - 6);
    $('strip').replaceChildren(...shown.slice(from, from + 18).map((y, i) => { const b = el('button', { title: L.names[y.entity], onclick: () => { now = from + i; place = 0; draw(); } }, el('img', { src: y.small, alt: L.names[y.entity] })); b.dataset.v = verdict(y); b.setAttribute('aria-current', from + i === now); return b; }));
    if (shown[now + 1]) new Image().src = shown[now + 1].file;
  }
  function arrange(id) {
    const g = $('group').value, s = $('state').value;
    shown = items.filter(x => (!g || x.group === g) && (!s || (s === 'open' ? !verdict(x) : s === 'later' ? !verdict(x) && here.later[x.id]?.later : s === 'changed' ? !verdict(x) && here.later[x.id]?.changed : verdict(x) === s)));
    now = Math.max(0, shown.findIndex(x => x.id === id)); place = 0; draw();
  }
  for (const id of ['group', 'state']) $(id).onchange = () => arrange(here.id);
  for (const [a, b, key] of [['wide', 'phone', 'device'], ['uk', 'en', 'lang']]) for (const id of [a, b]) {
    const paint = () => { $(a).setAttribute('aria-pressed', here[key] === a); $(b).setAttribute('aria-pressed', here[key] === b); };
    $(id).onclick = () => { here[key] = id; paint(); put(HERE, here); if (shown[now]) stage(shown[now]); };
    paint();
  }
  const undo = () => { if (!last) return; const { id, d, later: before } = last; if (d) state.d[id] = d; else delete state.d[id]; if (before) here.later[id] = before; last = null; save(); arrange(id); };
  // physical keys, so the Ukrainian layout works too
  const keys = { KeyA: () => decide('approve'), KeyS: later, KeyZ: undo, KeyE: () => { $('seen').checked = !$('seen').checked; $('seen').onchange(); }, KeyR: () => decide('reject'), ArrowRight: () => go(1), ArrowLeft: () => go(-1), ...Object.fromEntries([1, 2, 3, 4].map(n => [`Digit${n}`, () => reason(n - 1)])) };
  document.addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || event.target.matches('select, input:not([type=checkbox])') || !shown[now] || !keys[event.code]) return;
    event.preventDefault(); keys[event.code]();
  });
  window.addEventListener('resize', () => { if (shown[now]) stage(shown[now]); });
  $('reviewer').value = state.reviewer || ''; $('reviewer').oninput = save;
  const say = text => { const m = $('msg'); if (m) m.textContent = text; };
  $('export').onclick = () => {
    if (!$('reviewer').value.trim()) { say("Впишіть своє ім'я вгорі: рішення підписує людина."); $('reviewer').focus(); return; }
    const decisions = Object.fromEntries(Object.entries(state.d).filter(([, d]) => d.verdict)), day = new Date(), date = [day.getFullYear(), day.getMonth() + 1, day.getDate()].map(n => String(n).padStart(2, '0')).join('-');
    el('a', { href: URL.createObjectURL(new Blob([JSON.stringify({ reviewer: $('reviewer').value.trim(), reviewed_on: date, decisions }, null, 1)], { type: 'application/json' })), download: `decisions-${date}.json` }).click();
    here.saved = decided().length; save(); say(`Збережено рішень: ${Object.keys(decisions).length}.`);
  };
  $('import').onclick = () => $('file').click();
  $('file').onchange = async () => {
    try {
      const data = JSON.parse(await $('file').files[0].text()), { merged, report, text } = globalThis.mergeDecisions(state.d, data, items, $('reviewer').value);
      state.d = merged;
      for (const id of report.stale) again(id, data.decisions[id]);
      if (!$('reviewer').value.trim()) $('reviewer').value = data.reviewer || '';
      save(); arrange(here.id); say(text);
    } catch (error) { say(`Файл не прочитано: ${error.message}`); }
    $('file').value = '';
  };
  save();
  // open where the person stopped, otherwise at the first picture without a decision
  arrange(here.id && byId.has(here.id) ? here.id : items.find(x => !verdict(x))?.id);
  if (broken) say('Цей браузер не зберігає прогрес. Зберігайте рішення у файл перед закриттям сторінки.');
  else if (stale) say(`Записів змінилося після рішення: ${stale}. Їх треба переглянути ще раз.`);
})();
