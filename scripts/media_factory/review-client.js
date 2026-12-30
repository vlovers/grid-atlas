/* Runs inside the local acceptance page. Decisions live in the browser until the person saves them as a file.
   Cards are drawn page by page from data, so that the page stays quick with thousands of pictures. */
(() => {
  const $ = id => document.getElementById(id), read = id => JSON.parse($(id).textContent);
  const L = read('labels'), items = read('data'), KEY = document.body.dataset.key, PAGE = 60, LIMIT = 40;
  const state = JSON.parse(localStorage.getItem(KEY) || '{}');
  state.d = state.d || {};
  // decisions made on the page of an earlier batch stay valid while the record is the same
  for (const old of L.earlier) {
    const past = JSON.parse(localStorage.getItem(old) || '{}');
    state.reviewer = state.reviewer || past.reviewer;
    for (const [id, d] of Object.entries(past.d || {})) state.d[id] = state.d[id] || d;
  }
  const byId = new Map(items.map(x => [x.id, x]));
  for (const [id, d] of Object.entries(state.d)) if (!byId.has(id) || byId.get(id).print !== d.fingerprint) delete state.d[id];
  const verdict = x => state.d[x.id]?.verdict || '';
  const el = (tag, props = {}, ...children) => { const n = Object.assign(document.createElement(tag), props); n.append(...children.filter(c => c !== null && c !== undefined && c !== '')); return n; };
  const link = (href, text) => el('a', { href, target: '_blank', rel: 'noreferrer' }, text);
  const name = key => L.names[key] || key;

  const save = () => {
    state.reviewer = $('reviewer').value;
    localStorage.setItem(KEY, JSON.stringify(state));
    const all = Object.values(state.d).filter(d => d.verdict), yes = all.filter(d => d.verdict === 'approve').length;
    $('done').textContent = `${all.length} з ${items.length} рішень: ${yes} підтверджено, ${all.length - yes} відхилено`;
  };
  const proof = x => el('div', { className: 'proof' },
    el('p', {}, el('b', { className: `l${x.level}` }, `${L.levels[x.level]} (${x.tier})`)), el('p', {}, `Автор: ${x.creator || 'джерело не називає'}`),
    el('p', {}, 'Ліцензія: ', x.licenceUrl ? link(x.licenceUrl, x.licence) : `${x.licence} (посилання немає)`, ' · ', link(x.page, 'сторінка файлу'), ...(x.origin !== x.page ? [' · ', link(x.origin, 'першоджерело')] : [])),
    el('p', {}, x.rights), x.templates && el('p', {}, `Позначки джерела: ${x.templates}`), x.limits && el('p', {}, x.limits), el('p', {}, `Особа й подія: ${x.seen}`), el('p', {}, `Опис джерела: ${x.source}`));
  const caption = x => el('div', { className: 'caption' }, el('p', {}, x.uk), el('p', { className: 'en', lang: 'en' }, x.en));

  /** Why this picture cannot be approved alone yet; empty when it can. */
  const missing = (x, d) => [!d.evidence_reviewed && 'позначте, що докази прав переглянуто', x.checks.some(c => !d.resolved.includes(c)) && 'закрийте кожну окрему перевірку',
    !d.note.trim() && 'напишіть причину', x.gaps.length && `доповніть запис: ${x.gaps.join('; ')}`].filter(Boolean);
  function card(x) {
    const d = state.d[x.id] || {}, seen = el('input', { type: 'checkbox', className: 'seen', checked: !!d.evidence_reviewed });
    const checks = x.checks.map(c => el('input', { type: 'checkbox', className: 'check', value: c, checked: (d.resolved || []).includes(c) }));
    const note = el('input', { className: 'note', placeholder: 'Причина або примітка', value: d.note || '' }), message = el('p', { className: 'message' }, d.batch ? 'Пакетне рішення' : '');
    note.setAttribute('aria-label', 'Причина'); message.setAttribute('role', 'status');
    const now = () => ({ note: note.value, evidence_reviewed: seen.checked, resolved: checks.filter(c => c.checked).map(c => c.value), fingerprint: x.print });
    const article = el('article', { id: `card-${x.id}` });
    article.dataset.id = x.id;
    const paint = () => { article.dataset.v = verdict(x); };
    const store = v => { state.d[x.id] = { ...now(), verdict: v, batch: null }; message.textContent = ''; paint(); save(); };
    const approve = el('button', { className: 'approve', onclick: () => { const gaps = missing(x, now()); if (gaps.length) message.textContent = `Ще потрібно: ${gaps.join('; ')}.`; else store('approve'); } }, 'Підтверджую');
    // any later change of the conditions withdraws an approval
    for (const input of [seen, note, ...checks]) input.onchange = () => { const was = verdict(x); store(was === 'approve' && missing(x, now()).length ? '' : was); };
    const crop = x.cover && el('div', { className: `crop ${x.cover}`, role: 'img', ariaLabel: 'Кадр обкладинки' });
    if (crop) { crop.style.backgroundImage = `url("${x.small}")`; crop.style.backgroundPosition = x.focus; }
    // a portrait card of the site is 3:4
    const face = x.roles[0] === 'portrait' && el('div', { className: 'crop face', role: 'img', ariaLabel: 'Кадр картки пілота' });
    if (face) { face.style.backgroundImage = `url("${x.small}")`; face.style.backgroundPosition = x.focus; }
    article.append(el('a', { href: x.file, target: '_blank' }, el('img', { loading: 'lazy', src: x.small, alt: x.altUk, width: x.w, height: x.h })), el('h3', {}, name(x.entity), ' ', el('small', {}, x.year || 'рік невідомий')),
      el('p', { className: 'marks' }, ...x.roles.map((r, i) => el('span', { className: i ? 'role' : 'role main' }, name(r))), el('span', { className: `q${x.quality}` }, name(`q${x.quality}`)), x.top && el('span', { className: 'top' }, '★ рекомендована обкладинка'),
        ...x.checks.map(c => el('span', { className: 'held' }, `${name(c)}${c === 'tobacco' && x.brands ? `: ${x.brands}` : ''}`))), el('p', { className: 'kind' }, name(x.picture)), crop || '', face || '', caption(x), x.unproven && el('p', { className: 'lB' }, `Українське ім'я перевірити: ${x.unproven}`),
      el('details', {}, el('summary', {}, `Докази прав: ${x.tier}, ${x.licence}`), proof(x)),
      el('details', {}, el('summary', {}, "Зв'язки, alt, файл"), el('p', {}, x.links), el('p', {}, `Alt: ${x.altUk} / ${x.altEn}`), el('p', {}, `Оригінал ${x.size}, ${x.mp} Мп. ${x.template ? 'Підпис складено автоматично з F1DB.' : 'Підпис написано вручну.'}`)),
      el('div', { className: 'v' }, el('label', {}, seen, ' Докази прав переглянуто'), ...x.checks.map((c, i) => el('label', { className: 'held' }, checks[i], ` ${L.questions[c]}`)), note, approve,
        el('button', { className: 'reject', onclick: () => store('reject') }, 'Відхиляю'), el('button', { className: 'clear', onclick: () => { delete state.d[x.id]; draw(); save(); } }, 'Скинути'), message));
    paint();
    return article;
  }

  const filters = ['queue', 'picture', 'type', 'entity', 'decade', 'role', 'quality', 'level', 'licence', 'check', 'source', 'part', 'decision'];
  const matches = x => filters.every(f => {
    const v = $(`f-${f}`).value;
    if (!v) return true;
    if (f === 'check') return v === 'none' ? !x.checks.length : v === 'any' ? !!x.checks.length : x.checks.includes(v);
    if (f === 'decision') return v === 'open' ? !verdict(x) : verdict(x) === v;
    if (f === 'entity') return x.entities.includes(v);
    if (f === 'role') return v === 'top' ? x.top : x.roles.includes(v);
    if (f === 'source') return x.source_name === v;
    return String(x[f]) === v;
  }) && (!$('q').value.trim() || x.text.includes($('q').value.trim().toLowerCase()));
  const groupKey = { queue: x => `n${x.queue}`, picture: x => x.picture, entity: x => x.entity, licence: x => x.licence, decade: x => x.decade, role: x => x.roles[0], level: x => x.level, check: x => x.checks[0] || 'none', source: x => x.source_name, quality: x => `q${x.quality}`, part: x => x.part };

  let shown = [], page = 0;
  const pages = () => Math.max(1, Math.ceil(shown.length / PAGE));
  function arrange() {
    const by = $('group').value, order = L.order[by], groups = new Map();
    for (const x of items) if (matches(x)) { const k = groupKey[by](x); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(x); }
    const sorted = [...groups].sort(([a, m], [b, n]) => order ? order.indexOf(a) - order.indexOf(b) : by === 'decade' || by === 'part' ? a.localeCompare(b) : n.length - m.length || name(a).localeCompare(name(b), 'uk'));
    shown = sorted.flatMap(([k, list]) => list.map(x => ({ x, k, list })));
    page = Math.min(page, pages() - 1);
    draw();
  }
  function draw() {
    const box = $('groups'), slice = shown.slice(page * PAGE, page * PAGE + PAGE);
    box.replaceChildren();
    let last, grid;
    for (const { x, k, list } of slice) {
      if (k !== last) {
        grid = el('div', { className: 'grid' });
        const go = el('button', { className: 'group', onclick: () => openBatch(list) }, 'Пакет із цієї групи');
        box.append(el('section', {}, el('h2', {}, `${name(k)}: ${list.length} `, go), grid)); last = k;
      }
      grid.append(card(x));
    }
    if (!slice.length) box.append(el('p', {}, 'За цими фільтрами нічого немає.'));
    $('shown').textContent = `показано ${shown.length}`;
    document.querySelectorAll('.page').forEach(n => { n.textContent = `Сторінка ${page + 1} з ${pages()}`; });
    document.querySelectorAll('.prev').forEach(b => { b.disabled = !page; });
    document.querySelectorAll('.next').forEach(b => { b.disabled = page >= pages() - 1; });
  }
  const turn = step => { page = Math.min(pages() - 1, Math.max(0, page + step)); draw(); scrollTo(0, 0); };
  document.querySelectorAll('.prev').forEach(b => { b.onclick = () => turn(-1); });
  document.querySelectorAll('.next').forEach(b => { b.onclick = () => turn(1); });
  const refilter = () => { page = 0; arrange(); };
  for (const id of [...filters.map(f => `f-${f}`), 'group']) $(id).onchange = refilter;
  $('q').oninput = refilter;
  $('reset').onclick = () => { filters.forEach(f => { $(`f-${f}`).value = ''; }); $('q').value = ''; refilter(); };

  // --- one decision for a group, only after the proof of every picture was opened
  let batch = [];
  const opened = new Set(), ready = () => batch.filter(x => $(`b-${x.id}`)?.checked);
  const count = () => { $('b-count').textContent = `Позначено ${ready().length} з ${batch.length}`; $('b-go').disabled = !ready().length; };
  function openBatch(list) {
    const open = list.filter(x => !verdict(x)), free = open.filter(x => !x.checks.length && !x.gaps.length);
    batch = free.slice(0, LIMIT); opened.clear();
    $('b-info').textContent = `${batch.length} фото в пакеті. ${open.length - free.length} залишено на окремій перевірці (спірні права, непідтверджена особа або тютюновий брендинг).${free.length > LIMIT ? ` Ще ${free.length - LIMIT} увійдуть до наступного пакета.` : ''}`;
    $('b-rows').replaceChildren(...batch.map(x => {
      const box = el('input', { type: 'checkbox', id: `b-${x.id}`, disabled: true, onchange: count }), more = el('details', {}, el('summary', {}, 'Відкрити докази прав'), proof(x));
      more.ontoggle = () => { if (more.open) { opened.add(x.id); box.disabled = false; } };
      return el('div', { className: 'row' }, el('img', { src: x.small, alt: x.altUk, width: x.w, height: x.h }), el('div', {}, el('b', {}, `${name(x.entity)} ${x.year || ''}`), caption(x), more, el('label', {}, box, ' Права, особу й подію перевірено')));
    }));
    $('b-note').value = ''; $('b-message').textContent = ''; count(); $('batch').showModal();
  }
  $('batch-open').onclick = () => openBatch(shown.map(s => s.x));
  $('b-close').onclick = () => $('batch').close();
  $('b-go').onclick = () => {
    const note = $('b-note').value.trim();
    if (!$('reviewer').value.trim()) { $('b-message').textContent = "Спершу впишіть своє ім'я вгорі сторінки."; return; }
    if (!note) { $('b-message').textContent = 'Напишіть причину: чому прав достатньо.'; return; }
    const id = `batch-${new Date().toISOString()}`;
    for (const x of ready()) if (opened.has(x.id) && !x.checks.length) state.d[x.id] = { verdict: 'approve', note, fingerprint: x.print, evidence_reviewed: true, resolved: [], batch: id };
    save(); $('batch').close(); arrange();
  };

  $('reviewer').value = state.reviewer || '';
  $('reviewer').oninput = save;
  $('export').onclick = () => {
    if (!$('reviewer').value.trim()) { $('message').textContent = "Впишіть своє ім'я: рішення підписує людина."; $('reviewer').focus(); return; }
    const decisions = Object.fromEntries(Object.entries(state.d).filter(([, d]) => d.verdict));
    const blob = new Blob([JSON.stringify({ reviewer: $('reviewer').value.trim(), reviewed_on: new Date().toISOString().slice(0, 10), decisions }, null, 1)], { type: 'application/json' });
    el('a', { href: URL.createObjectURL(blob), download: 'decisions.json' }).click();
    $('message').textContent = `Збережено рішень: ${Object.keys(decisions).length}.`;
  };
  $('import').onclick = () => $('file').click();
  $('file').onchange = async () => {
    try {
      const data = JSON.parse(await $('file').files[0].text()), { merged, text } = globalThis.mergeDecisions(state.d, data, items, $('reviewer').value);
      state.d = merged;
      if (!$('reviewer').value.trim()) $('reviewer').value = data.reviewer || '';
      save(); arrange(); $('message').textContent = text;
    } catch (error) { $('message').textContent = `Файл не прочитано: ${error.message}`; }
    $('file').value = '';
  };
  save(); arrange();
})();
