import { qualifyIdent, quoteLiteral } from '$lib/engine';

/** True when PostgreSQL can refresh the view without blocking readers. */
export function materializedViewUniqueIndexSql(schema: string, view: string): string {
	return `SELECT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_index i
    JOIN pg_catalog.pg_class c ON c.oid = i.indrelid
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = ${quoteLiteral(schema)}
      AND c.relname = ${quoteLiteral(view)}
      AND i.indisunique AND i.indisvalid AND i.indisready
)::text`;
}

export function postgresBool(value: string | null | undefined): boolean {
	const text = (value ?? '').trim().toLowerCase();
	return text === 't' || text === 'true';
}

export function refreshMaterializedViewSql(schema: string, view: string, concurrent: boolean): string {
	const target = qualifyIdent('postgres', schema, view);
	return concurrent
		? `REFRESH MATERIALIZED VIEW CONCURRENTLY ${target}`
		: `REFRESH MATERIALIZED VIEW ${target}`;
}
