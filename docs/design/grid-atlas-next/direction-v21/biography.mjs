/** Reads an article in the shape of GET /api/drivers/:id/article: { title, body_markdown, references: [{ url, title, publisher }] }.
 * A manuscript file has the same body plus reference definitions, so both go through one function. */
const e = t => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export function fromManuscript(text) {
  const body = text.split(/^## Unresolved editorial work/m)[0], references = [...text.matchAll(/^\[([\w-]+)\]: (\S+) "([^"]+)"/gm)].map(m => ({ key: m[1], url: m[2], title: m[3] }));
  return { title: /^# (.+)$/m.exec(text)[1], body_markdown: body.replace(/^\[[\w-]+\]: .+$/gm, '').replace(/^# .+$/m, '').replace(/^UNPUBLISHED.*$/m, ''), references };
}
export function chapters(article) {
  return article.body_markdown.split(/^## /m).slice(1).map(part => { const [title, ...rest] = part.split('\n'); return { title: title.trim(), paragraphs: rest.join('\n').replace(/<!--.*?-->/gs, '').split(/\n\s*\n/).map(p => p.replace(/\s*\[[\w-]+\]/g, '').trim()).filter(Boolean) }; });
}
export function biography(article, { draft = false, figure = '' } = {}) {
  if (!article) return `<div class="bio"><h2>Біографія</h2><div class="tx"><p>Біографію готує редакція. Вона з'явиться тут після перевірки фактів і схвалення.</p><p class="q" style="margin-top:12px">А поки життя пілота в гонках розповідають дев'ять моментів вище: їх узято з перевірених історій архіву.</p></div></div>`;
  const list = chapters(article);
  return `<div class="bio"><div>${draft ? '<p class="draft">Чернетка, ще не схвалено</p>' : ''}<h2>Біографія</h2>${figure}</div><div class="tx">${list.map((c, i) => `<details${i ? '' : ' open'}><summary>${e(c.title)}</summary>${c.paragraphs.map(p => `<p>${e(p)}</p>`).join('')}</details>`).join('')}<details><summary>Джерела: ${article.references.length}</summary><ul>${article.references.map(r => `<li class="s"><a class="lnk" href="${e(r.url)}">${e(r.title)}</a></li>`).join('')}</ul></details></div></div>`;
}
