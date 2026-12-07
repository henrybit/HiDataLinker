import { describe, expect, it } from 'vitest';
import { MSSQL, MySQL, PLSQL, PostgreSQL, StandardSQL } from '@codemirror/lang-sql';
import type { ServerIdentity } from '$lib/api/types';
import { normalizeSqlDialect, sqlDialectFor } from './dialect';

function identity(overrides: Partial<ServerIdentity> = {}): ServerIdentity {
	return {
		product: 'mariadb',
		version: '11.4.2-MariaDB',
		versionComment: 'mariadb.org binary distribution',
		release: '11.4.2',
		sequences: true,
		systemVersioning: true,
		vector: false,
		analyzeJson: true,
		globalPriv: true,
		galera: false,
		oracleMode: false,
		...overrides
	};
}

describe('sql dialect helpers', () => {
	it('normalizes engine aliases for highlighting', () => {
		expect(normalizeSqlDialect('pgsql')).toBe('postgres');
		expect(normalizeSqlDialect('PostgreSQL')).toBe('postgres');
		expect(normalizeSqlDialect('mysql')).toBe('mysql');
		expect(normalizeSqlDialect('MariaDB')).toBe('mysql');
		expect(normalizeSqlDialect('oracle')).toBe('oracle');
		expect(normalizeSqlDialect('plsql')).toBe('oracle');
		expect(normalizeSqlDialect('sqlserver')).toBe('mssql');
		expect(normalizeSqlDialect('unknown')).toBe('standard');
	});

	it('maps engines to CodeMirror dialects', () => {
		expect(sqlDialectFor('postgres')).toBe(PostgreSQL);
		expect(sqlDialectFor('mysql')).toBe(MySQL);
		expect(sqlDialectFor('oracle')).toBe(PLSQL);
		expect(sqlDialectFor('mssql')).toBe(MSSQL);
		expect(sqlDialectFor(null)).toBe(StandardSQL);
	});

	it('highlights MariaDB keywords only when the server can use them', () => {
		const unprobed = sqlDialectFor('mariadb').spec;
		expect(unprobed.keywords?.toLowerCase()).toContain('sequence');
		expect(unprobed.keywords?.toLowerCase()).toContain('returning');
		expect(unprobed.types?.toLowerCase()).not.toContain('vector');

		const old = sqlDialectFor('mariadb', identity({ sequences: false, release: '10.2.44' })).spec;
		expect(old.keywords?.toLowerCase()).not.toMatch(/\bsequence\b/);
		expect(old.keywords?.toLowerCase()).not.toContain('returning');
		expect(old.types?.toLowerCase()).not.toContain('uuid');

		const vector = sqlDialectFor('mariadb', identity({ vector: true, release: '11.8.0' })).spec;
		expect(vector.types?.toLowerCase()).toContain('vector');
		expect(vector.builtin?.toLowerCase()).toContain('vec_distance_euclidean');

		expect(sqlDialectFor('mariadb', identity({ product: 'mysql' }))).toBe(MySQL);
		expect(sqlDialectFor('mysql', identity({ product: 'mariadb' })).spec.keywords?.toLowerCase()).toContain(
			'sequence'
		);
		expect(sqlDialectFor('mariadb', identity({ oracleMode: true }))).toBe(PLSQL);
	});
});
