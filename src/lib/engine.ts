export type EngineKind = 'mysql' | 'mariadb' | 'postgres' | 'mssql' | 'oracle';

export const ENGINE_PRESETS = {
	mysql: { name: 'MySQL', port: 3306, username: 'root', database: '' },
	mariadb: { name: 'MariaDB', port: 3306, username: 'root', database: '' },
	postgres: { name: 'PostgreSQL', port: 5432, username: 'postgres', database: 'postgres' },
	mssql: { name: 'SQL Server', port: 1433, username: 'sa', database: 'master' },
	oracle: { name: 'Oracle', port: 1521, username: 'system', database: 'FREEPDB1' }
} as const;

export function normalizeEngine(value: string | undefined | null): EngineKind {
	const engine = (value ?? 'mysql').trim().toLowerCase();
	if (engine === 'mariadb') return 'mariadb';
	if (engine === 'postgres' || engine === 'postgresql' || engine === 'pgsql') return 'postgres';
	if (engine === 'mssql' || engine === 'sqlserver' || engine === 'sql_server' || engine === 'sql-server') {
		return 'mssql';
	}
	if (engine === 'oracle' || engine === 'oracledb') return 'oracle';
	return 'mysql';
}

export function engineLabel(value: string | undefined | null): string {
	return ENGINE_PRESETS[normalizeEngine(value)].name;
}

export type ServerProduct = 'mariadb' | 'mysql' | 'other' | string;

/** Label from the probed server. Falls back to the saved connection type. */
export function sessionEngineLabel(connection: {
	engine: string;
	server?: { product: ServerProduct; release?: string } | null;
}): string {
	const server = connection.server;
	if (server?.product === 'mariadb') {
		return server.release ? `MariaDB ${server.release}` : 'MariaDB';
	}
	if (server?.product === 'mysql') {
		return server.release ? `MySQL ${server.release}` : 'MySQL';
	}
	return engineLabel(connection.engine);
}

export function serverCapability(
	connection: {
		server?: {
			sequences?: boolean;
			systemVersioning?: boolean;
			vector?: boolean;
			analyzeJson?: boolean;
			globalPriv?: boolean;
			galera?: boolean;
			oracleMode?: boolean;
		} | null;
	} | null | undefined,
	flag:
		| 'sequences'
		| 'systemVersioning'
		| 'vector'
		| 'analyzeJson'
		| 'globalPriv'
		| 'galera'
		| 'oracleMode'
): boolean {
	return connection?.server?.[flag] === true;
}

const NOTABLE_STORAGE_ENGINES = new Set(['aria', 'columnstore', 'spider', 'connect', 's3']);

/** MariaDB engines worth a tree badge. InnoDB and MyISAM stay unlabeled. */
export function notableStorageEngine(engine: string | null | undefined): string | null {
	const name = engine?.trim() ?? '';
	if (!name || !NOTABLE_STORAGE_ENGINES.has(name.toLowerCase())) return null;
	return name;
}

export function isMysqlFamily(value: string | undefined | null): boolean {
	const engine = normalizeEngine(value);
	return engine === 'mysql' || engine === 'mariadb';
}

/** MySQL and MariaDB can migrate to each other. Other engines match exactly. */
export function sameEngineFamily(
	left: string | undefined | null,
	right: string | undefined | null
): boolean {
	const a = normalizeEngine(left);
	const b = normalizeEngine(right);
	return a === b || (isMysqlFamily(a) && isMysqlFamily(b));
}

export function isPostgres(value: string | undefined | null): boolean {
	return normalizeEngine(value) === 'postgres';
}

export function isMssql(value: string | undefined | null): boolean {
	return normalizeEngine(value) === 'mssql';
}

export function isOracle(value: string | undefined | null): boolean {
	return normalizeEngine(value) === 'oracle';
}

/** Postgres schemas and Oracle users are the tree's second level. */
export function isSchemaScoped(value: string | undefined | null): boolean {
	const engine = normalizeEngine(value);
	return engine === 'postgres' || engine === 'oracle';
}

export function isDefaultConnectionName(name: string | undefined | null): boolean {
	const trimmed = name?.trim() ?? '';
	if (!trimmed) return true;
	return Object.values(ENGINE_PRESETS).some((preset) => preset.name === trimmed);
}

export function schemaNoun(value: string | undefined | null): 'Schema' | 'Database' {
	return isSchemaScoped(value) ? 'Schema' : 'Database';
}

export function quoteIdent(engine: string | undefined | null, name: string): string {
	if (isMssql(engine)) return `[${name.replaceAll(']', ']]')}]`;
	if (isPostgres(engine) || isOracle(engine)) return `"${name.replaceAll('"', '""')}"`;
	return `\`${name.replaceAll('`', '``')}\``;
}

export function quoteLiteral(value: string | null): string {
	if (value == null) return 'NULL';
	return `'${value.replaceAll("'", "''")}'`;
}

export function qualifyIdent(engine: string | undefined | null, schema: string, name?: string): string {
	if (isMssql(engine)) {
		const database = quoteIdent(engine, schema);
		if (!name) return `${database}.`;
		const dot = name.indexOf('.');
		if (dot > 0 && !name.slice(dot + 1).includes('.')) {
			return `${database}.${quoteIdent(engine, name.slice(0, dot))}.${quoteIdent(engine, name.slice(dot + 1))}`;
		}
		return `${database}.${quoteIdent(engine, 'dbo')}.${quoteIdent(engine, name)}`;
	}
	const prefix = quoteIdent(engine, schema);
	return name ? `${prefix}.${quoteIdent(engine, name)}` : `${prefix}.`;
}
