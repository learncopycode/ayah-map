import type { Edge, MapDoc, MapNode, Topic } from './types';
import { now, uid } from './util';

/** The "Knowledge" starter map. */
export function knowledgeSample(): { topic: Topic; map: MapDoc } {
  const t = now();
  const topic: Topic = { id: uid('t'), name: 'Knowledge', createdAt: t, updatedAt: t };
  const keys = ['96:1', '96:4', '96:5', '20:114', '2:31', '2:32', '39:9', '58:11', '35:28'];
  const center: MapNode = { id: uid('n'), kind: 'topic', ref: topic.id, x: 0, y: 0, z: 0, pinned: true };
  const nodes: MapNode[] = [center];
  const byKey: Record<string, string> = {};
  keys.forEach((k, i) => {
    const a = (i / keys.length) * Math.PI * 2;
    const id = uid('n');
    byKey[k] = id;
    nodes.push({ id, kind: 'ayah', ref: k, x: Math.cos(a) * 90, y: Math.sin(a) * 90, z: ((i % 3) - 1) * 40, pinned: false });
  });
  const e = (from: string, to: string, type?: string, label?: string): Edge => ({ id: uid('e'), from, to, ...(type ? { type } : {}), ...(label ? { label } : {}) });
  const edges: Edge[] = [
    e(center.id, byKey['96:1'], undefined, 'begins with'),
    e(byKey['96:1'], byKey['96:4'], 'leads-to'),
    e(byKey['96:4'], byKey['96:5'], 'explains'),
    e(center.id, byKey['20:114'], undefined, 'a prayer for it'),
    e(center.id, byKey['2:31']),
    e(byKey['2:31'], byKey['2:32'], 'leads-to'),
    e(center.id, byKey['39:9']),
    e(byKey['39:9'], byKey['58:11'], 'result-of', 'raised in rank'),
    e(center.id, byKey['35:28'], undefined, 'brings awe'),
    e(byKey['35:28'], byKey['39:9'], 'same-root'),
  ];
  return { topic, map: { id: 'root', owner: null, nodes, edges, updatedAt: t } };
}
