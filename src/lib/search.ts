import { getCollection, render } from 'astro:content';
import { sortedTopics, pad } from './topics';

// One record per page section (intro + each `##` heading), so results deep-link to anchors.
export interface SearchRecord {
  url: string;
  page: string; // page title
  section: string; // section heading ('' for the intro)
  kind: string; // label shown on the result, e.g. "Lecture 04" or "Assessment"
  text: string; // plain text of the section
}

/** Turn MDX source into plain text: drop code, imports, JSX tags (keeping quoted attribute values), markdown symbols. */
function toPlain(src: string): string {
  return src
    .replace(/^(import|export)\s.*$/gm, ' ')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, ' ')
    .replace(/<\/?[A-Za-z][^>]*>/g, (tag) => {
      const vals = [...tag.matchAll(/=\s*(?:"([^"]*)"|'([^']*)')/g)].map((m) => m[1] ?? m[2]);
      return ' ' + vals.filter((v) => /[a-z]{3}/i.test(v) && !/^[\w-]+$/.test(v)).join(' ') + ' ';
    })
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[`*_>#|]+/g, ' ')
    .replace(/[{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function sectionsOf(entry: any, url: string, page: string, kind: string): Promise<SearchRecord[]> {
  const { headings } = await render(entry);
  const h2 = headings.filter((h) => h.depth === 2);
  const parts = (entry.body ?? '').split(/^##\s+.*$/m);
  const out: SearchRecord[] = [];
  parts.forEach((part: string, i: number) => {
    const text = toPlain(part);
    const h = i === 0 ? null : h2[i - 1];
    if (!text && !h) return;
    out.push({ url: h ? `${url}#${h.slug}` : url, page, section: h?.text ?? '', kind, text });
  });
  return out;
}

export async function buildSearchIndex(): Promise<SearchRecord[]> {
  const records: SearchRecord[] = [];

  for (const t of await sortedTopics()) {
    const url = `/topics/${t.id}/`;
    const kind = `Lecture ${pad(t.data.order)}`;
    records.push({ url, page: t.data.title, section: '', kind, text: t.data.takeaway });
    records.push(...(await sectionsOf(t, url, t.data.title, kind)));
  }

  const assessment = (await getCollection('assessment')).sort((a, b) => (a.data.order ?? 99) - (b.data.order ?? 99));
  for (const a of assessment) {
    const url = a.id === 'index' ? '/assessment/' : `/assessment/${a.id}/`;
    records.push(...(await sectionsOf(a, url, a.data.title, 'Assessment')));
  }

  return records;
}
