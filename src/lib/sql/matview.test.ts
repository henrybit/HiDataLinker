import { describe, expect, it } from 'vitest';
import {
	materializedViewUniqueIndexSql,
	postgresBool,
	refreshMaterializedViewSql
} from './matview';

describe('materialized view refresh', () => {
	it('uses CONCURRENTLY only when a unique index exists', () => {
		expect(postgresBool('t')).toBe(true);
		expect(postgresBool('true')).toBe(true);
		expect(postgresBool('f')).toBe(false);
		expect(refreshMaterializedViewSql('shop', 'sales', true)).toBe(
			'REFRESH MATERIALIZED VIEW CONCURRENTLY "shop"."sales"'
		);
		expect(refreshMaterializedViewSql('shop', 'sales', false)).toBe(
			'REFRESH MATERIALIZED VIEW "shop"."sales"'
		);
		expect(materializedViewUniqueIndexSql('shop', "o'brien")).toContain("'o''brien'");
	});
});
