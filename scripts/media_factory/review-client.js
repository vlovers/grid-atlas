/* Runs inside the local acceptance page. Decisions live in the browser until the person saves them as a file. */
(() => {
  const $ = id => document.getElementById(id), KEY = document.body.dataset.key;
  const state = JSON.parse(localStorage.getItem(KEY) || '{}');
  state.d = state.d || {};
  const cards = [...document.querySelectorAll('article')], byId = new Map(cards.map(a => [a.dataset.id, a]));
  const list = (a, key) => a.dataset[key] ? a.dataset[key].split('|') : [];
  const heldCount = a => list(a, 'checks').length;

  const save = () => {
    state.reviewer = $('reviewer').value;
    localStorage.setItem(KEY, JSON.stringify(state));
    const done = Object.values(state.d).filter(d => d.verdict);
    $('done').textContent = `${done.length} з ${cards.length} рішень`;
  };
  const paint = a => {
    const d = state.d[a.dataset.id] || {};
    if (d.verdict) a.dataset.v = d.verdict; else delete a.dataset.v;
    a.querySelector('.note').value = d.note || '';
    a.querySelector('.seen').checked = !!d.evidence_reviewed;
    a.querySelectorAll('.check').forEach(c => { c.checked = (d.resolved || []).includes(c.value); });
    a.querySelector('.message').textContent = d.batch ? 'Пакетне рішення' : '';
  };
  const read = a => ({ note: a.querySelector('.note').value, evidence_reviewed: a.querySelector('.seen').checked,
    resolved: [...a.querySelectorAll('.check:checked')].map(c => c.value), fingerprint: a.dataset.print });
  /** Why this picture cannot be approved alone yet; empty when it can. */
  const missing = (a, d) => [
    !d.evidence_reviewed && 'позначте, що докази прав переглянуто',
    list(a, 'checks').some(c => !d.resolved.includes(c)) && 'закрийте кожну окрему перевірку',
    !d.note.trim() && 'напишіть причину'].filter(Boolean);

  for (const a of cards) {
    const old = state.d[a.dataset.id];
    // a changed record needs a new look
    if (old && old.fingerprint !== a.dataset.print) delete state.d[a.dataset.id];
    paint(a);
    const store = verdict => { state.d[a.dataset.id] = { ...read(a), verdict, batch: null }; paint(a); save(); };
    a.querySelector('.approve').onclick = () => {
      const gaps = missing(a, read(a));
      if (gaps.length) { a.querySelector('.message').textContent = `Ще потрібно: ${gaps.join('; ')}.`; return; }
      store('approve');
    };
    a.querySelector('.reject').onclick = () => store('reject');
    a.querySelector('.clear').onclick = () => { delete state.d[a.dataset.id]; paint(a); save(); };
    // any later change of the conditions withdraws an approval
    for (const input of a.querySelectorAll('.note, .seen, .check')) input.onchange = () => {
      const was = state.d[a.dataset.id]?.verdict, next = read(a);
      store(was === 'approve' && missing(a, next).length ? '' : was || '');
    };
  }

  const filters = ['type', 'entity', 'licence', 'decade', 'role', 'level', 'check', 'decision'];
  const labels = JSON.parse($('labels').textContent);
  const matches = a => filters.every(name => {
    const v = $(`f-${name}`).value;
    if (!v) return true;
    if (name === 'check') return v === 'none' ? !heldCount(a) : v === 'any' ? !!heldCount(a) : list(a, 'checks').includes(v);
    if (name === 'decision') return v === 'open' ? !a.dataset.v : a.dataset.v === v;
    if (name === 'entity') return list(a, 'entities').includes(v);
    if (name === 'role') return list(a, 'roles').includes(v);
    return a.dataset[name] === v;
  }) && (!$('q').value.trim() || a.textContent.toLowerCase().includes($('q').value.trim().toLowerCase()));
  const groupKey = { entity: a => a.dataset.entity, licence: a => a.dataset.licence, decade: a => a.dataset.decade, role: a => list(a, 'roles')[0],
    level: a => a.dataset.level, check: a => list(a, 'checks')[0] || 'none', source: a => a.dataset.source };

  const visible = () => cards.filter(a => !a.hidden);
  const arrange = () => {
    const by = $('group').value, groups = new Map();
    for (const a of cards) {
      a.hidden = !matches(a);
      const key = groupKey[by](a);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(a);
    }
    const order = labels.order[by], rank = k => order ? order.indexOf(k) : 0;
    const sorted = [...groups].sort(([a, x], [b, y]) => order ? rank(a) - rank(b) : by === 'decade' ? a.localeCompare(b) : y.length - x.length || a.localeCompare(b));
    $('groups').replaceChildren(...sorted.map(([key, items]) => {
      const section = document.createElement('section'), shown = items.filter(a => !a.hidden).length;
      section.hidden = !shown;
      const head = document.createElement('h2'), grid = document.createElement('div'), button = document.createElement('button');
      head.textContent = `${labels.names[key] || key}: ${shown} `;
      button.textContent = 'Пакет із цієї групи'; button.className = 'group'; button.onclick = () => openBatch(items.filter(a => !a.hidden));
      head.append(button); grid.className = 'grid'; grid.append(...items); section.append(head, grid);
      return section;
    }));
    $('shown').textContent = `показано ${visible().length}`;
  };
  for (const id of [...filters.map(f => `f-${f}`), 'group']) $(id).onchange = arrange;
  $('q').oninput = arrange;
  $('reset').onclick = () => { filters.forEach(f => { $(`f-${f}`).value = ''; }); $('q').value = ''; arrange(); };

  // --- one decision for a group, only after the proof of every picture was opened
  let batch = [];
  const LIMIT = 40, opened = new Set();
  const ready = () => batch.filter(a => $(`b-${a.dataset.id}`)?.checked);
  const count = () => { $('b-count').textContent = `Позначено ${ready().length} з ${batch.length}`; $('b-go').disabled = !ready().length; };
  function openBatch(items) {
    const open = items.filter(a => !a.dataset.v), free = open.filter(a => !heldCount(a));
    batch = free.slice(0, LIMIT);
    opened.clear();
    $('b-info').textContent = `${batch.length} фото в пакеті. ${open.length - free.length} залишено на окремій перевірці (спірні права, непідтверджена особа або тютюновий брендинг).${free.length > LIMIT ? ` Ще ${free.length - LIMIT} увійдуть до наступного пакета.` : ''}`;
    $('b-rows').replaceChildren(...batch.map(a => {
      const row = document.createElement('div'), img = a.querySelector('img').cloneNode(), side = document.createElement('div');
      row.className = 'row'; img.loading = 'eager';
      const title = document.createElement('b'); title.textContent = a.querySelector('h3').textContent;
      const proof = document.createElement('details'), summary = document.createElement('summary');
      summary.textContent = 'Відкрити докази прав';
      proof.append(summary, a.querySelector('.proof').cloneNode(true));
      const label = document.createElement('label'), box = document.createElement('input');
      box.type = 'checkbox'; box.id = `b-${a.dataset.id}`; box.disabled = true; box.onchange = count;
      label.append(box, ' Права, особу й подію перевірено');
      proof.ontoggle = () => { if (proof.open) { opened.add(a.dataset.id); box.disabled = false; } };
      side.append(title, a.querySelector('.caption').cloneNode(true), proof, label); row.append(img, side);
      return row;
    }));
    $('b-note').value = ''; $('b-message').textContent = ''; count(); $('batch').showModal();
  }
  $('batch-open').onclick = () => openBatch(visible());
  $('b-close').onclick = () => $('batch').close();
  $('b-go').onclick = () => {
    const note = $('b-note').value.trim();
    if (!$('reviewer').value.trim()) { $('b-message').textContent = "Спершу впишіть своє ім'я вгорі сторінки."; return; }
    if (!note) { $('b-message').textContent = 'Напишіть причину: чому прав достатньо.'; return; }
    const id = `batch-${new Date().toISOString()}`;
    for (const a of ready()) if (opened.has(a.dataset.id) && !heldCount(a)) {
      state.d[a.dataset.id] = { verdict: 'approve', note, fingerprint: a.dataset.print, evidence_reviewed: true, resolved: [], batch: id };
      paint(byId.get(a.dataset.id));
    }
    save(); $('batch').close(); arrange();
  };

  $('reviewer').value = state.reviewer || '';
  $('reviewer').oninput = save;
  $('export').onclick = () => {
    if (!$('reviewer').value.trim()) { $('message').textContent = "Впишіть своє ім'я: рішення підписує людина."; $('reviewer').focus(); return; }
    const decisions = Object.fromEntries(Object.entries(state.d).filter(([, d]) => d.verdict));
    const blob = new Blob([JSON.stringify({ reviewer: $('reviewer').value.trim(), reviewed_on: new Date().toISOString().slice(0, 10), decisions }, null, 1)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob); link.download = 'decisions.json'; link.click();
    $('message').textContent = `Збережено рішень: ${Object.keys(decisions).length}.`;
  };
  save(); arrange();
})();
