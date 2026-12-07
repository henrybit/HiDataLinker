import { MSSQL, MySQL, PLSQL, PostgreSQL, StandardSQL, SQLDialect, type SQLDialect as SQLDialectType } from '@codemirror/lang-sql';
import type { ServerIdentity } from '$lib/api/types';

export type SqlDialectKind = 'mysql' | 'postgres' | 'mssql' | 'oracle' | 'standard';

/** Sample similarity query. Not executed until the user runs it. */
export const VECTOR_DISTANCE_TEMPLATE = `SELECT VEC_DISTANCE_EUCLIDEAN(embedding, VEC_FromText('[0.1, 0.2, 0.3, 0.4]')) AS distance
FROM vectors
ORDER BY distance
LIMIT 10`;

export function normalizeSqlDialect(value: string | undefined | null): SqlDialectKind {
	const engine = (value ?? '').trim().toLowerCase();
	if (engine === 'postgres' || engine === 'postgresql' || engine === 'pgsql') return 'postgres';
	if (engine === 'oracle' || engine === 'oracledb' || engine === 'plsql') return 'oracle';
	if (
		engine === 'mssql' ||
		engine === 'sqlserver' ||
		engine === 'sql_server' ||
		engine === 'sql-server' ||
		engine === 'tsql'
	) {
		return 'mssql';
	}
	if (engine === 'mysql' || engine === 'mariadb') return 'mysql';
	return 'standard';
}

export function sqlDialectFor(
	engine: string | undefined | null,
	server?: ServerIdentity | null
): SQLDialectType {
	if (server?.oracleMode) return PLSQL;
	switch (normalizeSqlDialect(engine)) {
		case 'postgres':
			return PostgreSQL;
		case 'oracle':
			return PLSQL;
		case 'mssql':
			return MSSQL;
		case 'mysql': {
			const chosen = (engine ?? '').trim().toLowerCase();
			const maria =
				server?.product === 'mariadb' || (server?.product !== 'mysql' && server?.product !== 'other' && chosen === 'mariadb');
			return maria ? mariaDialect(server) : MySQL;
		}
		default:
			return StandardSQL;
	}
}

function mariaDialect(server?: ServerIdentity | null): SQLDialectType {
	const keywords = ['except', 'intersect'];
	if (!server || server.sequences) keywords.push('sequence', 'period');
	if (!server || releaseAtLeast(server.release, 10, 5)) keywords.push('returning');
	const types: string[] = [];
	if (server?.vector) types.push('vector');
	if (!server || releaseAtLeast(server.release, 10, 7)) types.push('uuid');
	if (!server || releaseAtLeast(server.release, 10, 10)) types.push('inet4', 'inet6');
	const builtin = server?.vector ? 'vec_distance_euclidean vec_distance_cosine vec_fromtext' : '';
	return SQLDialect.define({
		...MySQL.spec,
		keywords: `${MySQL.spec.keywords ?? ''} ${keywords.join(' ')}`,
		types: `${MySQL.spec.types ?? ''} ${types.join(' ')}`,
		builtin: `${MySQL.spec.builtin ?? ''} ${builtin}`
	});
}

function releaseAtLeast(release: string, major: number, minor: number, patch = 0): boolean {
	const [maj = 0, min = 0, pat = 0] = release.split('.').map((part) => Number(part) || 0);
	return maj > major || (maj === major && (min > minor || (min === minor && pat >= patch)));
}
