import type { ParsedPlan, PlanNode } from './pg-plan';

const META = new Set([
	'select_id',
	'r_loops',
	'r_total_time_ms',
	'r_rows',
	'r_filtered',
	'rows',
	'filtered',
	'cost',
	'read_cost',
	'key',
	'key_length',
	'possible_keys',
	'used_columns',
	'attached_condition',
	'access_type',
	'table_name',
	'using_join_buffer'
]);

/** Turn MariaDB `EXPLAIN FORMAT=JSON` / `ANALYZE FORMAT=JSON` into the shared plan tree. */
export function parseMariaPlan(json: string): ParsedPlan {
	const rootValue = JSON.parse(json) as unknown;
	const ids = { value: 0 };
	const root = toNode(rootValue, 'query', 0, ids) ?? emptyNode(ids, 0, 'empty');
	assignExclusive(root);
	const nodes = flatten(root);
	const analyzed = nodes.some((node) => node.actualRows != null || node.inclusiveTime != null);
	const executionTime = nodes.reduce<number | null>((best, node) => {
		if (node.inclusiveTime == null) return best;
		return best == null ? node.inclusiveTime : Math.max(best, node.inclusiveTime);
	}, null);
	const hottest = nodes.reduce<PlanNode | null>((best, node) => {
		const score = analyzed ? (node.exclusiveTime ?? 0) : node.exclusiveCost;
		const bestScore = best ? (analyzed ? (best.exclusiveTime ?? 0) : best.exclusiveCost) : -1;
		return score > bestScore ? node : best;
	}, null);
	return {
		root,
		nodes,
		analyzed,
		planningTime: null,
		executionTime,
		triggers: [],
		hottestId: hottest?.id ?? null
	};
}

function toNode(
	value: unknown,
	label: string,
	depth: number,
	ids: { value: number }
): PlanNode | null {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
	const obj = value as Record<string, unknown>;
	const table = asRecord(obj.table);
	const source = table ?? obj;
	const children: PlanNode[] = [];
	for (const [key, child] of Object.entries(obj)) {
		if (key === 'table' || META.has(key)) continue;
		if (Array.isArray(child)) {
			for (const item of child) {
				const node = toNode(item, key, depth + 1, ids);
				if (node) children.push(node);
			}
		} else if (child && typeof child === 'object') {
			const node = toNode(child, key, depth + 1, ids);
			if (node) children.push(node);
		}
	}
	const nodeType = text(source.access_type) || label.replaceAll('_', ' ');
	const title = text(source.table_name) || nodeType;
	const details: string[] = [];
	const keyName = text(source.key);
	if (keyName) details.push(`key: ${keyName}`);
	const condition = text(source.attached_condition);
	if (condition) details.push(condition);
	const id = ids.value++;
	return {
		id,
		depth,
		nodeType,
		title,
		details,
		output: [],
		startupCost: 0,
		totalCost: numberAt(source, 'cost', 'read_cost'),
		exclusiveCost: 0,
		planRows: numberAt(source, 'rows'),
		planWidth: 0,
		actualRows: source.r_rows == null ? null : numberAt(source, 'r_rows'),
		actualLoops: source.r_loops == null ? null : numberAt(source, 'r_loops'),
		inclusiveTime: source.r_total_time_ms == null ? null : numberAt(source, 'r_total_time_ms'),
		exclusiveTime: null,
		buffers: null,
		estimateFactor: null,
		underestimated: false,
		misestimated: false,
		children
	};
}

function assignExclusive(node: PlanNode) {
	for (const child of node.children) assignExclusive(child);
	const childCost = node.children.reduce((sum, child) => sum + child.totalCost, 0);
	node.exclusiveCost = Math.max(0, node.totalCost - childCost);
	if (node.inclusiveTime != null) {
		const childTime = node.children.reduce((sum, child) => sum + (child.inclusiveTime ?? 0), 0);
		node.exclusiveTime = Math.max(0, node.inclusiveTime - childTime);
	}
}

function flatten(node: PlanNode, out: PlanNode[] = []): PlanNode[] {
	out.push(node);
	for (const child of node.children) flatten(child, out);
	return out;
}

function emptyNode(ids: { value: number }, depth: number, title: string): PlanNode {
	return {
		id: ids.value++,
		depth,
		nodeType: title,
		title,
		details: [],
		output: [],
		startupCost: 0,
		totalCost: 0,
		exclusiveCost: 0,
		planRows: 0,
		planWidth: 0,
		actualRows: null,
		actualLoops: null,
		inclusiveTime: null,
		exclusiveTime: null,
		buffers: null,
		estimateFactor: null,
		underestimated: false,
		misestimated: false,
		children: []
	};
}

function asRecord(value: unknown): Record<string, unknown> | null {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
	return value as Record<string, unknown>;
}

function text(value: unknown): string {
	return typeof value === 'string' ? value : '';
}

function numberAt(source: Record<string, unknown>, ...keys: string[]): number {
	for (const key of keys) {
		const value = source[key];
		if (typeof value === 'number' && Number.isFinite(value)) return value;
		if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) {
			return Number(value);
		}
	}
	return 0;
}
