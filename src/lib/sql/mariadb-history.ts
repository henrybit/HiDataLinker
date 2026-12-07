import { qualifyIdent } from '$lib/engine';

const TIMESTAMP =
	/^[0-9]{4}-[0-9]{2}-[0-9]{2}[ T][0-9]{2}:[0-9]{2}:[0-9]{2}(?:\.[0-9]{1,6})?$/;

export function systemTimeClause(asOf: string, until: string): string {
	const from = asOf.trim();
	const to = until.trim();
	if (!from && !to) return '';
	if (from && !TIMESTAMP.test(from)) {
		throw new Error('asOf');
	}
	if (to && !TIMESTAMP.test(to)) {
		throw new Error('until');
	}
	if (to && !from) {
		throw new Error('asOf');
	}
	const start = sqlTimestamp(from);
	if (!to) return `FOR SYSTEM_TIME AS OF TIMESTAMP '${start}'`;
	return `FOR SYSTEM_TIME BETWEEN TIMESTAMP '${start}' AND TIMESTAMP '${sqlTimestamp(to)}'`;
}

export function historySelect(
	engine: string | undefined | null,
	schema: string,
	table: string,
	limit: number,
	offset: number,
	asOf: string,
	until: string
): string {
	const clause = systemTimeClause(asOf, until);
	const from = `SELECT * FROM ${qualifyIdent(engine, schema, table)}`;
	const tail = clause ? ` ${clause}` : '';
	return `${from}${tail} LIMIT ${limit} OFFSET ${offset}`;
}

function sqlTimestamp(value: string): string {
	return value.trim().replace('T', ' ');
}
