import { useEffect, useMemo, useState } from 'react';
import { useCurrentMap, useStore } from '../store';
import { loadRoots, loadSurahWords, rootOccurrences, spacedRoot } from '../quran/words';
import { useNodeLabel } from '../hooks';
import { ResultCard } from './SearchPanel';
import { Icon } from './Icon';

const PAGE = 20;

/** Every ayah that uses a root, with its forms (lemmas) and their counts. */
export function RootPanel() {
  const root = useStore((s) => s.studyRoot);
  const selection = useStore((s) => s.selection);
  const map = useCurrentMap();
  const label = useNodeLabel();
  const [roots, setRoots] = useState<Record<string, string> | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const [forms, setForms] = useState<[string, number][] | null>(null);
  const [form, setForm] = useState<string | null>(null);
  const [formsOf, setFormsOf] = useState<Map<string, string[]>>(new Map()); // ayah → lemmas present

  useEffect(() => { loadRoots().then(setRoots).catch(() => {}); }, []);
  useEffect(() => { setLimit(PAGE); setForm(null); }, [root]);
  const occ = useMemo(() => (roots && root ? rootOccurrences(roots, root) : []), [roots, root]);

  // Lemma breakdown: needs the word files of the surahs involved.
  useEffect(() => {
    setForms(null);
    if (!occ.length) return;
    let live = true;
    const surahs = [...new Set(occ.map((o) => Number(o.key.split(':')[0])))];
    Promise.all(surahs.map((s) => loadSurahWords(s).then((w) => [s, w] as const))).then((all) => {
      if (!live) return;
      const bySurah = new Map(all);
      const counts = new Map<string, number>();
      const per = new Map<string, string[]>();
      for (const o of occ) {
        const [s, a] = o.key.split(':').map(Number);
        const words = bySurah.get(s)?.[a - 1] ?? [];
        const lemmas: string[] = [];
        for (const p of o.words) {
          const lem = words[p - 1]?.[3] || words[p - 1]?.[0] || '?';
          counts.set(lem, (counts.get(lem) ?? 0) + 1);
          lemmas.push(lem);
        }
        per.set(o.key, lemmas);
      }
      setForms([...counts.entries()].sort((a, b) => b[1] - a[1]));
      setFormsOf(per);
    }).catch(() => {});
    return () => { live = false; };
  }, [occ]);

  if (!root) return null;
  const onMap = new Set(map.nodes.filter((n) => n.kind === 'ayah').map((n) => n.ref));
  const selNode = selection?.type === 'node' ? map.nodes.find((n) => n.id === selection.id) : undefined;
  const shown = form ? occ.filter((o) => formsOf.get(o.key)?.includes(form)) : occ;
  const total = occ.reduce((a, o) => a + o.words.length, 0);

  return (
    <div className="root-panel" data-testid="root-panel">
      <header className="details-head">
        <div className="ref-chip"><Icon name="root" size={16} /></div>
        <div className="details-title grow">
          <h2><span lang="ar" dir="rtl" className="root-letters">{spacedRoot(root)}</span></h2>
          <span className="muted small">Root · {total} words in {occ.length} ayahs</span>
        </div>
      </header>
      {!forms && occ.length > 0 && <p className="muted small">Loading forms…</p>}
      {forms && forms.length > 1 && (
        <section className="section">
          <h3>Forms</h3>
          <div className="chips">
            <button type="button" className={`chip ${!form ? 'on' : ''}`} onClick={() => setForm(null)}>All ({occ.length})</button>
            {forms.map(([f, c]) => (
              <button type="button" key={f} className={`chip ${form === f ? 'on' : ''}`} onClick={() => { setForm(form === f ? null : f); setLimit(PAGE); }} lang="ar">
                <span className="ar-inline" dir="rtl">{f}</span> <span className="muted">{c}</span>
              </button>
            ))}
          </div>
        </section>
      )}
      {selNode && <p className="link-from">Linking from <strong className={selNode.kind !== 'ayah' ? 'topic-name' : 'ref'}>{label(selNode)}</strong> — use “Add &amp; link”.</p>}
      <ul className="results">
        {shown.slice(0, limit).map((o) => (
          <ResultCard key={o.key} k={o.key} terms={[]} onMap={onMap.has(o.key)} linkFrom={selNode?.id ?? null} linkFromLabel={selNode ? label(selNode) : ''} rootWords={o.words} />
        ))}
      </ul>
      {shown.length > limit && <button type="button" className="btn wide" onClick={() => setLimit((l) => l + PAGE * 2)}>Show more ({shown.length - limit} left)</button>}
      <p className="hint">Roots and forms: Quranic Arabic Corpus (morphology v0.4, GPL).</p>
    </div>
  );
}
