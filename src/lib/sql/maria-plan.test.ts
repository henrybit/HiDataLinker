import { describe, expect, it } from 'vitest';
import { parseMariaPlan } from './maria-plan';

const ANALYZE = `{
  "query_block": {
    "select_id": 1,
    "r_total_time_ms": 1.5,
    "nested_loop": [
      { "table": { "table_name": "orders", "access_type": "ALL", "rows": 100, "r_rows": 80, "r_total_time_ms": 1.2 } },
      { "table": { "table_name": "lines", "access_type": "ref", "rows": 2, "r_rows": 2, "r_total_time_ms": 0.2, "key": "order_id" } }
    ]
  }
}`;

describe('MariaDB plan JSON', () => {
	it('builds a tree from nested loop tables', () => {
		const plan = parseMariaPlan(ANALYZE);
		expect(plan.analyzed).toBe(true);
		expect(plan.nodes.map((node) => node.title)).toContain('orders');
		expect(plan.nodes.map((node) => node.title)).toContain('lines');
		expect(plan.executionTime).toBe(1.5);
		const lines = plan.nodes.find((node) => node.title === 'lines');
		expect(lines?.details).toContain('key: order_id');
		expect(lines?.actualRows).toBe(2);
	});
});
