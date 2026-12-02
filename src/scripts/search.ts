// Client-side search over /search.json (topic explainers + assessment pages).
export interface SearchRecord { url: string; page: string; section: string; kind: string; text: string }
export interface Hit extends SearchRecord { score: number; snippet: string }

let cache: Promise<SearchRecord[]> | null = null;
export const loadIndex = () => (cache ??= fetch('/search.json').then((r) => r.json()));

const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const reEsc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function search(records: SearchRecord[], query: string, limit = 50): Hit[] {
  const terms = norm(query).split(/\s+/).filter((t) => t.length > 1);
  if (!terms.length) return [];
  const hits: Hit[] = [];
  for (const r of records) {
    const page = norm(r.page), sec = norm(r.section), text = norm(r.text);
    let score = 0;
    let ok = true;
    for (const t of terms) {
      const inText = text.split(t).length - 1;
      const s = (page.includes(t) ? 10 : 0) + (sec.includes(t) ? 6 : 0) + Math.min(inText, 5);
      if (!s) { ok = false; break; }
      score += s;
    }
    if (!ok) continue;
    if (sec.includes(norm(query.trim())) || page.includes(norm(query.trim()))) score += 8;
    hits.push({ ...r, score, snippet: snippet(r.text, terms) });
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, limit);
}

function snippet(text: string, terms: string[], len = 160): string {
  const n = norm(text);
  let at = -1;
  for (const t of terms) { const i = n.indexOf(t); if (i >= 0 && (at < 0 || i < at)) at = i; }
  const start = Math.max(0, at - 50);
  let s = text.slice(start, start + len);
  return (start > 0 ? '…' : '') + s + (start + len < text.length ? '…' : '');
}

export function highlight(s: string, query: string): string {
  const terms = norm(query).split(/\s+/).filter((t) => t.length > 1).map(reEsc);
  const out = esc(s);
  if (!terms.length) return out;
  // Text was not diacritic-normalised for display; match case-insensitively on the escaped string.
  return out.replace(new RegExp(`(${terms.join('|')})`, 'gi'), '<mark>$1</mark>');
}

export function renderHit(h: Hit, query: string): string {
  const title = h.section ? `${esc(h.page)} <span class="sr-sep">›</span> ${highlight(h.section, query)}` : highlight(h.page, query);
  return `<a class="sr-hit" href="${esc(h.url)}"><span class="sr-kind">${esc(h.kind)}</span><span class="sr-title">${title}</span><span class="sr-snip">${highlight(h.snippet, query)}</span></a>`;
}
