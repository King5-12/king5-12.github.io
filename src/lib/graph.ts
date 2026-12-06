import { getCollection } from 'astro:content';

export interface GraphModule {
	id: string;
	name: string;
	en: string;
	color: string;
	angle: number;
}

export interface GraphNode {
	id: string;
	slug: string;
	href: string;
	title: string;
	description: string;
	category: 'research' | 'comparisons' | 'prompts';
	moduleId: string;
	tags: string[];
	date: string;
	color: string;
}

export interface GraphEdge {
	source: string;
	target: string;
	reason: 'link' | 'tag' | 'topic';
	weight: number;
}

export interface KnowledgeGraph {
	modules: GraphModule[];
	nodes: GraphNode[];
	edges: GraphEdge[];
}

export const GRAPH_MODULES: GraphModule[] = [
	{ id: 'runtime', name: 'Agent 运行时', en: 'Runtime', color: '#8fd3f4', angle: -155 },
	{ id: 'multi-agent', name: '多 Agent 编排与工作台', en: 'Orchestration', color: '#b9aef5', angle: -110 },
	{ id: 'ui-motion', name: 'UI 与可视化动效', en: 'UI & Motion', color: '#f2c98c', angle: -60 },
	{ id: 'rsi', name: '自我改进与 RSI', en: 'Self-Improvement', color: '#f0a6b8', angle: -15 },
	{ id: 'multimodal', name: '多模态与文档解析', en: 'Multimodal', color: '#8ee3c2', angle: 28 },
	{ id: 'engineering', name: '工程与数据基础', en: 'Engineering', color: '#cbd5e1', angle: 75 },
	{ id: 'comparisons', name: '横向对比报告', en: 'Comparisons', color: '#f7b277', angle: 125 },
	{ id: 'prompts', name: 'Prompt 提示词库', en: 'Prompts', color: '#93c5fd', angle: 168 },
];

const TAG_TO_MODULE: Record<string, string> = {
	'Agent 运行时': 'runtime',
	'多 Agent 编排与工作台': 'multi-agent',
	'UI 与可视化动效': 'ui-motion',
	'自我改进与 RSI': 'rsi',
	'多模态与文档解析': 'multimodal',
	'工程工具与数据基础': 'engineering',
};

const moduleById = Object.fromEntries(GRAPH_MODULES.map((m) => [m.id, m]));

function detectModule(id: string, tags: string[]): { category: GraphNode['category']; moduleId: string } {
	if (id.startsWith('comparisons/')) return { category: 'comparisons', moduleId: 'comparisons' };
	if (id.startsWith('prompts/')) return { category: 'prompts', moduleId: 'prompts' };
	for (const t of tags) {
		if (TAG_TO_MODULE[t]) return { category: 'research', moduleId: TAG_TO_MODULE[t] };
	}
	return { category: 'research', moduleId: 'engineering' };
}

function extractTokens(id: string, title: string): string[] {
	const raw = `${id} ${title}`.toLowerCase();
	const tokens = raw.match(/[a-z0-9]{3,}/g) ?? [];
	const stop = new Set(['research', 'comparisons', 'prompts', 'index', 'agent', 'agents', 'report', 'study', 'and', 'the', 'for', 'with']);
	return [...new Set(tokens.filter((t) => !stop.has(t)))];
}

let cachedGraph: Promise<KnowledgeGraph> | null = null;

export function getKnowledgeGraph(): Promise<KnowledgeGraph> {
	if (cachedGraph) return cachedGraph;
	cachedGraph = buildGraph();
	return cachedGraph;
}

async function buildGraph(): Promise<KnowledgeGraph> {
	const docs = await getCollection('docs');
	const filtered = docs.filter((d) => {
		if (d.id === 'index' || d.id === '' || d.id === 'research' || d.id === 'research/index') return false;
		return d.id.startsWith('research/') || d.id.startsWith('comparisons/') || d.id.startsWith('prompts/');
	});

	const nodes: GraphNode[] = filtered.map((d) => {
		const tags = (d.data.tags as string[] | undefined) ?? [];
		const { category, moduleId } = detectModule(d.id, tags);
		const mod = moduleById[moduleId] ?? GRAPH_MODULES[0];
		const slug = d.id.replace(/\/index$/, '');
		return {
			id: slug,
			slug,
			href: `/${slug}/`,
			title: d.data.title,
			description: d.data.description ?? '',
			category,
			moduleId,
			tags,
			date: (d.data.date as string | undefined) ?? '',
			color: mod.color,
		};
	});

	const tokenMap = new Map<string, string[]>();
	for (const n of nodes) tokenMap.set(n.id, extractTokens(n.id, n.title));

	const edgeMap = new Map<string, GraphEdge>();
	const addEdge = (a: string, b: string, reason: GraphEdge['reason'], weight: number) => {
		if (a === b) return;
		const [s, t] = a < b ? [a, b] : [b, a];
		const key = `${s}|${t}`;
		const prev = edgeMap.get(key);
		if (!prev || weight > prev.weight) {
			edgeMap.set(key, { source: s, target: t, reason, weight });
		}
	};

	for (let i = 0; i < nodes.length; i++) {
		for (let j = i + 1; j < nodes.length; j++) {
			const A = nodes[i];
			const B = nodes[j];

			// 1. 跨研究/对比的关键词强关联（如 codex <-> codex-vs-deepseek-harness-plugins）
			const tA = tokenMap.get(A.id) ?? [];
			const tB = tokenMap.get(B.id) ?? [];
			const sharedTok = tA.filter((x) => tB.includes(x));
			if (sharedTok.length >= 1 && (A.category !== B.category || sharedTok.length >= 2)) {
				addEdge(A.id, B.id, 'topic', 3 + sharedTok.length);
				continue;
			}

			// 2. 共享细分标签或主标签
			const sharedTags = A.tags.filter((t) => B.tags.includes(t));
			if (sharedTags.length >= 2) {
				addEdge(A.id, B.id, 'tag', 3);
			} else if (sharedTags.length === 1 && A.moduleId === B.moduleId) {
				addEdge(A.id, B.id, 'tag', 1.5);
			}
		}
	}

	return {
		modules: GRAPH_MODULES,
		nodes,
		edges: [...edgeMap.values()],
	};
}

export async function getRelatedNodes(currentId: string, limit = 8): Promise<GraphNode[]> {
	const graph = await getKnowledgeGraph();
	const normalized = currentId.replace(/^\/|\/$/g, '').replace(/\/index$/, '');
	const byId = new Map(graph.nodes.map((n) => [n.id, n]));
	const scored = new Map<string, number>();

	for (const e of graph.edges) {
		if (e.source === normalized) scored.set(e.target, (scored.get(e.target) ?? 0) + e.weight);
		else if (e.target === normalized) scored.set(e.source, (scored.get(e.source) ?? 0) + e.weight);
	}

	const cur = byId.get(normalized);
	if (scored.size < limit && cur) {
		for (const n of graph.nodes) {
			if (n.id !== normalized && n.moduleId === cur.moduleId && !scored.has(n.id)) {
				scored.set(n.id, 0.5);
			}
		}
	}

	return [...scored.entries()]
		.sort((a, b) => b[1] - a[1])
		.slice(0, limit)
		.map(([id]) => byId.get(id)!)
		.filter(Boolean);
}
