import type { MapDoc, Topic, Note } from '../types';
import { entityKey } from '../types';
import type { QuranData } from '../quran/data';
import { adjacency, clusterColors, hiddenByCollapse, neighbourhood, reachableFrom, topicOwnership, TOPIC_COLOR, UNLINKED_COLOR } from './analysis';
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
  topicFilter: string | null;
  showAllLabels: boolean;
  pathHighlight: { nodes: string[]; edges: string[] } | null;
  connectFrom: string | null;
  view: '3d' | '2d';
  reducedMotion: boolean;
}

export function buildSceneModel(i: ModelInput): SceneModel & { legend: { id: string; name: string; color: string }[] } {
  const { map } = i;
  const adj = adjacency(map);
  const owner = topicOwnership(map, adj);
  const colors = clusterColors(map.nodes);
  const { hidden, counts } = hiddenByCollapse(map, adj);
  const filterSet = i.topicFilter && map.nodes.some((n) => n.id === i.topicFilter) ? reachableFrom(adj, i.topicFilter) : null;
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

  const colorOf = new Map<string, string>();
  const nodes: SceneNode[] = map.nodes.map((n) => {
    const isTopic = n.kind === 'topic';
    const o = owner.get(n.id);
    const color = isTopic ? TOPIC_COLOR : o ? colors.get(o) ?? UNLINKED_COLOR : UNLINKED_COLOR;
    colorOf.set(n.id, isTopic ? colors.get(n.id) ?? TOPIC_COLOR : color);
    let state: SceneNode['state'] = 'normal';
    if (hidden.has(n.id) || (filterSet && !filterSet.has(n.id))) state = 'hidden';
    else if (focusSet && !focusSet.has(n.id)) state = 'faded';
    const inner = i.maps['inner:' + entityKey(n)];
    const chapter = !isTopic && i.quran ? i.quran.chapters[Number(n.ref.split(':')[0]) - 1] : null;
    return {
      id: n.id, kind: n.kind, x: n.x, y: n.y, z: n.z, pinned: n.pinned,
      color,
      label: isTopic ? i.topics[n.ref]?.name ?? 'Topic' : n.ref,
      sublabel: chapter?.name,
      badge: inner ? Math.max(0, inner.nodes.length - 1) || undefined : undefined,
      collapsedCount: n.collapsed ? counts.get(n.id) || undefined : undefined,
      hasNote: !!i.notes[entityKey(n)],
      anchor: !isTopic ? o : undefined,
      state,
      selected: n.id === selNode,
      highlighted: pathNodes.has(n.id),
      connectSource: n.id === i.connectFrom,
    };
  });
  const stateOf = new Map(nodes.map((n) => [n.id, n.state]));
  const edges: SceneEdge[] = map.edges.map((e) => {
    const sa = stateOf.get(e.from), sb = stateOf.get(e.to);
    const state: SceneEdge['state'] = sa === 'hidden' || sb === 'hidden' ? 'hidden' : sa === 'faded' || sb === 'faded' ? 'faded' : 'normal';
    const touchesSel = !!selNode && (e.from === selNode || e.to === selNode);
    return {
      id: e.id, from: e.from, to: e.to, label: e.label,
      color: colorOf.get(e.from) === TOPIC_COLOR ? '#d9b65c' : colorOf.get(e.from) ?? UNLINKED_COLOR,
      state,
      showLabel: i.showAllLabels || touchesSel || pathEdges.has(e.id),
      selected: selEdge?.id === e.id,
      highlighted: pathEdges.has(e.id),
    };
  });
  const legend = map.nodes.filter((n) => n.kind === 'topic').map((n) => ({ id: n.id, name: i.topics[n.ref]?.name ?? 'Topic', color: colors.get(n.id)! }));
  return { mapId: map.id, nodes, edges, view: i.view, reducedMotion: i.reducedMotion, legend };
}
