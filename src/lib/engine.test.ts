import { describe, expect, it } from 'vitest';
import {
	engineLabel,
	normalizeEngine,
	notableStorageEngine,
	serverCapability,
	sessionEngineLabel,
	qualifyIdent,
	quoteIdent,
	quoteLiteral,
	schemaNoun
} from './engine';

describe('engine helpers', () => {
	it('normalizes engine aliases', () => {
		expect(normalizeEngine('PostgreSQL')).toBe('postgres');
		expect(normalizeEngine('pgsql')).toBe('postgres');
		expect(normalizeEngine('mysql')).toBe('mysql');
		expect(normalizeEngine('MariaDB')).toBe('mariadb');
		expect(normalizeEngine('sqlserver')).toBe('mssql');
		expect(normalizeEngine('Oracle')).toBe('oracle');
		expect(engineLabel('postgres')).toBe('PostgreSQL');
		expect(engineLabel('mariadb')).toBe('MariaDB');
		expect(engineLabel('mssql')).toBe('SQL Server');
		expect(engineLabel('oracle')).toBe('Oracle');
		expect(schemaNoun('mysql')).toBe('Database');
		expect(schemaNoun('pgsql')).toBe('Schema');
		expect(schemaNoun('mssql')).toBe('Database');
		expect(schemaNoun('oracle')).toBe('Schema');
	});

	it('labels a session from the probed server', () => {
		expect(sessionEngineLabel({ engine: 'mysql' })).toBe('MySQL');
		expect(
			sessionEngineLabel({
				engine: 'mysql',
				server: { product: 'mariadb', release: '11.4.2' }
			})
		).toBe('MariaDB 11.4.2');
		expect(
			sessionEngineLabel({
				engine: 'mariadb',
				server: { product: 'mysql', release: '8.0.36' }
			})
		).toBe('MySQL 8.0.36');
		expect(
			serverCapability(
				{ server: { sequences: true, vector: false } },
				'sequences'
			)
		).toBe(true);
		expect(serverCapability({ server: { sequences: true } }, 'vector')).toBe(false);
		expect(serverCapability(null, 'sequences')).toBe(false);
		expect(notableStorageEngine('Aria')).toBe('Aria');
		expect(notableStorageEngine('InnoDB')).toBeNull();
	});

	it('quotes identifiers per dialect', () => {
		expect(quoteIdent('mysql', 'a`b')).toBe('`a``b`');
		expect(quoteIdent('mariadb', 'shop')).toBe('`shop`');
		expect(quoteIdent('postgres', 'a"b')).toBe('"a""b"');
		expect(quoteIdent('mssql', 'a]b')).toBe('[a]]b]');
		expect(quoteIdent('oracle', 'a"b')).toBe('"a""b"');
		expect(qualifyIdent('postgres', 'public', 'users')).toBe('"public"."users"');
		expect(qualifyIdent('mysql', 'shop')).toBe('`shop`.');
		expect(qualifyIdent('mssql', 'Adventure', 'dbo.Users')).toBe('[Adventure].[dbo].[Users]');
		expect(qualifyIdent('oracle', 'HR', 'EMP')).toBe('"HR"."EMP"');
	});

	it('quotes SQL literals', () => {
		expect(quoteLiteral(null)).toBe('NULL');
		expect(quoteLiteral("O'Brien")).toBe("'O''Brien'");
	});
});
