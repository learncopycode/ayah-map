import type { LayoutMode, MapDoc, Note, RelationType, Topic, ViewFilter } from '../types';
import { entityKey } from '../types';
import type { QuranData } from '../quran/data';
import { adjacency, clusterColors, hiddenByCollapse, neighbourhood, reachableFrom, topicOwnership, KIND_COLOR, UNLINKED_COLOR } from './analysis';
import type { SceneEdge, SceneModel, SceneNode } from './Scene';
import type { Selection } from '../store';

export interface ModelInput {
  map: MapDoc;
  maps: Record<string, MapDoc>;
  topics: Record<string, Topic>;
  notes: Record<string, Note>;
  quran: QuranData | null;
  selection: Selection;
  focusHops: 0 | 1 | 2;
  filter: ViewFilter;
  relationTypes: RelationType[];
  showAllLabels: boolean;
  pathHighlight: { nodes: string[]; edges: string[] } | null;
  connectFrom: string | null;
  view: '3d' | '2d';
  reducedMotion: boolean;
}

export interface LegendData {
  topics: { id: string; name: string; color: string }[];
  types: RelationType[];
  /** The view's topics are not on this floor, so the topic filter is off. */
  topicsMissing: boolean;
}

/** Which arrows a filter keeps. */
export function edgeVisible(type: string | undefined, f: ViewFilter) {
  if (!f.types.length) return true;
  return type ? f.types.includes(type) : f.types.includes('untyped');
}

/** Sort key for ordered layouts, or null for free layout / non-ayah nodes. */
export function orderKey(q: QuranData, ref: string, layout: LayoutMode): number | null {
  if (layout === 'free') return null;
  const [s, a] = ref.split(':').map(Number);
  if (layout === 'surah') return q.offsets[s] + a;
  return (q.chapters[s - 1].order ?? s) * 1000 + a;
}

export function buildSceneModel(i: ModelInput): SceneModel & { legend: LegendData } {
  const { map, filter: f } = i;
  const types = new Map(i.relationTypes.map((t) => [t.id, t]));

  // Arrows filtered by type take part in nothing (reachability, focus, layout).
  const keptEdges = map.edges.filter((e) => edgeVisible(e.type, f));
  const view = { nodes: map.nodes, edges: keptEdges };
  const adj = adjacency(view);
  const owner = topicOwnership(view, adj);
  const colors = clusterColors(map.nodes);
  const { hidden, counts } = hiddenByCollapse(view, adj);

  // Topic filter: what the view's topics reach on this floor.
  const filterTopics = map.nodes.filter((n) => n.kind === 'topic' && f.topics.includes(n.ref));
  let reach: Set<string> | null = null;
  if (filterTopics.length) {
    reach = new Set();
    for (const t of filterTopics) for (const id of reachableFrom(adj, t.id)) reach.add(id);
  }

  const selNode = i.selection?.type === 'node' ? i.selection.id : null;
  const selEdge = i.selection?.type === 'edge' ? map.edges.find((e) => e.id === i.selection!.id) : null;
  const focusCentre = selNode ?? (selEdge ? selEdge.from : null);
  let focusSet: Set<string> | null = null;
  if (i.focusHops > 0 && focusCentre) {
    focusSet = neighbourhood(adj, focusCentre, i.focusHops);
    if (selEdge) for (const id of neighbourhood(adj, selEdge.to, i.focusHops)) focusSet.add(id);
  }
  const pathNodes = new Set(i.pathHighlight?.nodes ?? []);
  const pathEdges = new Set(i.pathHighlight?.edges ?? []);

  const ayahHidden = (ref: string) => {
    const q = i.quran;
    if (!q) return false;
    const c = q.chapters[Number(ref.split(':')[0]) - 1];
    if (!c) return false;
    if (f.place !== 'all' && c.place !== f.place) return true;
    const o = c.order ?? c.id;
    return o < f.revelation[0] || o > f.revelation[1];
  };

  const colorOf = new Map<string, string>();
  const nodes: SceneNode[] = map.nodes.map((n) => {
    const ek = entityKey(n);
    const o = owner.get(n.id);
    const color = n.kind === 'ayah' ? (o ? colors.get(o) ?? UNLINKED_COLOR : UNLINKED_COLOR) : KIND_COLOR[n.kind];
    colorOf.set(n.id, n.kind === 'topic' ? colors.get(n.id) ?? KIND_COLOR.topic : color);
    let state: SceneNode['state'] = 'normal';
    if (hidden.has(n.id) || (reach && !reach.has(n.id))) state = 'hidden';
    else if (f.hasNotes && n.kind !== 'topic' && !i.notes[ek]) state = 'hidden';
    else if (n.kind === 'ayah' && ayahHidden(n.ref)) state = 'hidden';
    else if (focusSet && !focusSet.has(n.id)) state = 'faded';
    const inner = i.maps['inner:' + ek];
    const chapter = n.kind === 'ayah' && i.quran ? i.quran.chapters[Number(n.ref.split(':')[0]) - 1] : null;
    return {
      id: n.id, kind: n.kind, x: n.x, y: n.y, z: n.z, pinned: n.pinned,
      color,
      label: n.kind === 'ayah' ? n.ref : i.topics[n.ref]?.name ?? 'Topic',
      sublabel: chapter?.name,
      badge: inner ? Math.max(0, inner.nodes.length - 1) || undefined : undefined,
      collapsedCount: n.collapsed ? counts.get(n.id) || undefined : undefined,
      hasNote: !!i.notes[ek],
      anchor: n.kind === 'ayah' ? o : undefined,
      order: n.kind === 'ayah' && i.quran ? orderKey(i.quran, n.ref, f.layout) ?? undefined : undefined,
      state,
      selected: n.id === selNode,
      highlighted: pathNodes.has(n.id),
      connectSource: n.id === i.connectFrom,
    };
  });

  const stateOf = new Map(nodes.map((n) => [n.id, n.state]));
  const kept = new Set(keptEdges.map((e) => e.id));
  const edges: SceneEdge[] = map.edges.map((e) => {
    const sa = stateOf.get(e.from), sb = stateOf.get(e.to);
    let state: SceneEdge['state'] = sa === 'hidden' || sb === 'hidden' ? 'hidden' : sa === 'faded' || sb === 'faded' ? 'faded' : 'normal';
    if (!kept.has(e.id)) state = 'hidden';
    const touchesSel = !!selNode && (e.from === selNode || e.to === selNode);
    const t = e.type ? types.get(e.type) : undefined;
    const fallback = colorOf.get(e.from) === KIND_COLOR.topic ? '#d9b65c' : colorOf.get(e.from) ?? UNLINKED_COLOR;
    const label = t ? (e.label ? `${t.name} · ${e.label}` : t.name) : e.label;
    return {
      id: e.id, from: e.from, to: e.to, label,
      color: t?.color ?? fallback,
      dash: t?.dash ?? 'solid',
      state,
      showLabel: i.showAllLabels || touchesSel || pathEdges.has(e.id),
      selected: selEdge?.id === e.id,
      highlighted: pathEdges.has(e.id),
    };
  });

  const usedTypes = new Set(map.edges.map((e) => e.type).filter(Boolean));
  const legend: LegendData = {
    topics: map.nodes.filter((n) => n.kind === 'topic').map((n) => ({ id: n.id, name: i.topics[n.ref]?.name ?? 'Topic', color: colors.get(n.id)! })),
    types: i.relationTypes.filter((t) => usedTypes.has(t.id)),
    topicsMissing: f.topics.length > 0 && !filterTopics.length,
  };
  return { mapId: map.id, nodes, edges, view: i.view, reducedMotion: i.reducedMotion, layout: f.layout, legend };
}
