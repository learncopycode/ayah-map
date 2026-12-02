import { useEffect, useMemo, useState } from 'react';
import { useStore } from './store';
import { getVerse, type Verse } from './quran/data';
import type { AyahKey, MapNode } from './types';
import { entityKey } from './types';

export function useReducedMotion() {
  const [rm, setRm] = useState(() => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const mq = matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => setRm(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return rm;
}

export function useIsDesktop() {
  const [d, setD] = useState(() => typeof matchMedia !== 'undefined' && matchMedia('(min-width: 900px)').matches);
  useEffect(() => {
    const mq = matchMedia('(min-width: 900px)');
    const on = () => setD(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return d;
}

export function useVerse(key: AyahKey | null | undefined): Verse | null {
  const quran = useStore((s) => s.quran);
  const lang = useStore((s) => s.settings.lang);
  return useMemo(() => (quran && key ? getVerse(quran, key, lang) : null), [quran, key, lang]);
}

/** Display name for a node: "2:255" or the topic name. */
export function useNodeLabel() {
  const topics = useStore((s) => s.topics);
  return (n: Pick<MapNode, 'kind' | 'ref'>) => (n.kind === 'topic' ? topics[n.ref]?.name ?? 'Topic' : n.ref);
}

export function innerCount(maps: Record<string, { nodes: unknown[] }>, n: Pick<MapNode, 'kind' | 'ref'>) {
  const m = maps['inner:' + entityKey(n)];
  return m ? Math.max(0, m.nodes.length - 1) : 0;
}
