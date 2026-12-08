#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const SERVER = { name: 'hidatalinker-db', version: '1.4.0' };
const NOT_RUNNING = 'HiDataLinker is not running. Open the desktop app and turn on MCP service.';

const connection = {
	type: 'object',
	properties: {
		connectionId: { type: 'string', description: 'Saved HiDataLinker connection id' }
	},
	required: ['connectionId'],
	additionalProperties: false
};

const schemaObject = {
	type: 'object',
	properties: {
		connectionId: { type: 'string' },
		schema: { type: 'string', description: 'Database or schema name' }
	},
	required: ['connectionId', 'schema'],
	additionalProperties: false
};

function tool(name, description, inputSchema, readOnly) {
	return {
		name,
		description,
		inputSchema,
		annotations: {
			readOnlyHint: readOnly,
			openWorldHint: true,
			destructiveHint: false
		}
	};
}

const TOOLS = [
	tool(
		'list_connections',
		'List saved HiDataLinker connections without passwords, usernames, or certificate paths. Each item has id, name, engine, host, port, and connected.',
		{ type: 'object', properties: {}, additionalProperties: false },
		true
	),
	tool(
		'connect',
		'Open a saved connection by id. Uses the password stored in HiDataLinker. Do not pass a password. Fails when the desktop app has no saved password for that connection.',
		connection,
		false
	),
	tool('list_databases', 'List databases or schemas on an open connection.', connection, true),
	tool('list_tables', 'List tables in a database or schema.', schemaObject, true),
	tool('list_views', 'List views in a database or schema.', schemaObject, true),
	tool('list_indexes', 'List indexes in a database or schema.', schemaObject, true),
	tool('list_triggers', 'List triggers in a database or schema.', schemaObject, true),
	tool(
		'list_routines',
		'List functions and procedures in a database or schema.',
		schemaObject,
		true
	),
	tool(
		'get_columns',
		'List columns for a table or view.',
		{
			type: 'object',
			properties: {
				connectionId: { type: 'string' },
				schema: { type: 'string' },
				table: { type: 'string' }
			},
			required: ['connectionId', 'schema', 'table'],
			additionalProperties: false
		},
		true
	),
	tool(
		'get_ddl',
		'Return the DDL for one object. kind is table, view, index, trigger, function, or procedure.',
		{
			type: 'object',
			properties: {
				connectionId: { type: 'string' },
				schema: { type: 'string' },
				kind: {
					type: 'string',
					enum: ['table', 'view', 'index', 'trigger', 'function', 'procedure']
				},
				name: { type: 'string' }
			},
			required: ['connectionId', 'schema', 'kind', 'name'],
			additionalProperties: false
		},
		true
	),
	tool(
		'preview_table',
		'Read a page of rows from a table. limit is capped at 1000.',
		{
			type: 'object',
			properties: {
				connectionId: { type: 'string' },
				schema: { type: 'string' },
				table: { type: 'string' },
				limit: { type: 'integer' },
				offset: { type: 'integer' }
			},
			required: ['connectionId', 'schema', 'table'],
			additionalProperties: false
		},
		true
	),
	tool(
		'query',
		'Run one read-only SQL statement. Only SELECT, WITH…SELECT, EXPLAIN, SHOW, DESCRIBE, DESC, TABLE, or VALUES are allowed. Writes, multiple statements, and file functions are rejected. Results are capped at 5000 rows.',
		{
			type: 'object',
			properties: {
				connectionId: { type: 'string' },
				schema: { type: 'string', description: 'Optional database or schema search path' },
				sql: { type: 'string' }
			},
			required: ['connectionId', 'sql'],
			additionalProperties: false
		},
		true
	)
];

const TOOL_NAMES = new Set(TOOLS.map((item) => item.name));

function endpointPath() {
	return path.join(os.homedir(), '.hidatalinker', 'agent', 'endpoint.json');
}

function readEndpoint() {
	let raw;
	try {
		raw = fs.readFileSync(endpointPath(), 'utf8');
	} catch {
		throw new Error(NOT_RUNNING);
	}
	let value;
	try {
		value = JSON.parse(raw);
	} catch {
		throw new Error('HiDataLinker agent endpoint is unreadable. Restart the desktop app.');
	}
	const port = value && value.port;
	const token = value && value.token;
	if (!Number.isInteger(port) || port < 1 || port > 65535) {
		throw new Error('HiDataLinker agent endpoint has no port');
	}
	if (typeof token !== 'string' || token.length === 0) {
		throw new Error('HiDataLinker agent endpoint has no token');
	}
	return { port, token };
}

function postTool(name, args) {
	const endpoint = readEndpoint();
	const body = Buffer.from(JSON.stringify(args ?? {}));
	return new Promise((resolve, reject) => {
		const req = http.request(
			{
				host: '127.0.0.1',
				port: endpoint.port,
				path: `/v1/tools/${name}`,
				method: 'POST',
				headers: {
					Authorization: `Bearer ${endpoint.token}`,
					'Content-Type': 'application/json',
					'Content-Length': body.length,
					Connection: 'close'
				},
				timeout: 120000
			},
			(res) => {
				const chunks = [];
				res.on('data', (chunk) => chunks.push(chunk));
				res.on('end', () => {
					const text = Buffer.concat(chunks).toString('utf8');
					let payload;
					try {
						payload = JSON.parse(text);
					} catch {
						reject(new Error('HiDataLinker returned a non-JSON response'));
						return;
					}
					if (res.statusCode === 200 && payload.ok === true) {
						resolve(payload.result ?? null);
						return;
					}
					const message =
						typeof payload.error === 'string' && payload.error
							? payload.error
							: 'HiDataLinker request failed';
					reject(new Error(message));
				});
			}
		);
		req.on('timeout', () => {
			req.destroy(new Error('HiDataLinker request timed out'));
		});
		req.on('error', () => {
			reject(new Error(NOT_RUNNING));
		});
		req.end(body);
	});
}

function initializeResult(message) {
	const requested =
		message && message.params && typeof message.params.protocolVersion === 'string'
			? message.params.protocolVersion
			: '2024-11-05';
	const version =
		requested.startsWith('2024-') || requested.startsWith('2025-') ? requested : '2024-11-05';
	return {
		protocolVersion: version,
		capabilities: { tools: { listChanged: false } },
		serverInfo: SERVER,
		instructions:
			'Use the running HiDataLinker desktop app. Do not ask for database passwords. query is read-only and accepts one statement.'
	};
}

async function toolsCall(params) {
	const name = params && typeof params.name === 'string' ? params.name : '';
	if (!/^[A-Za-z0-9_]+$/.test(name) || !TOOL_NAMES.has(name)) {
		return textResult('unknown tool', true);
	}
	const args = params.arguments && typeof params.arguments === 'object' ? params.arguments : {};
	try {
		const result = await postTool(name, args);
		return textResult(JSON.stringify(result, null, 2), false);
	} catch (error) {
		return textResult(error instanceof Error ? error.message : 'HiDataLinker request failed', true);
	}
}

function textResult(text, isError) {
	return {
		content: [{ type: 'text', text }],
		isError
	};
}

async function handleMessage(message) {
	if (!message || typeof message !== 'object' || !Object.hasOwn(message, 'id')) {
		return null;
	}
	const method = typeof message.method === 'string' ? message.method : '';
	try {
		let result;
		if (method === 'initialize') result = initializeResult(message);
		else if (method === 'ping') result = {};
		else if (method === 'tools/list') result = { tools: TOOLS };
		else if (method === 'tools/call') result = await toolsCall(message.params || {});
		else {
			return {
				jsonrpc: '2.0',
				id: message.id,
				error: { code: -32601, message: 'method not found' }
			};
		}
		return { jsonrpc: '2.0', id: message.id, result };
	} catch (error) {
		return {
			jsonrpc: '2.0',
			id: message.id,
			error: {
				code: -32603,
				message: error instanceof Error ? error.message : 'internal error'
			}
		};
	}
}

let buffer = Buffer.alloc(0);
let framed = false;
let decided = false;
let chain = Promise.resolve();

function writeMessage(message) {
	const body = JSON.stringify(message);
	if (framed) {
		process.stdout.write(`Content-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`);
	} else {
		process.stdout.write(`${body}\n`);
	}
}

function enqueue(message) {
	chain = chain
		.then(async () => {
			const response = await handleMessage(message);
			if (response) writeMessage(response);
		})
		.catch((error) => {
			process.stderr.write(`${error instanceof Error ? error.message : 'mcp error'}\n`);
		});
}

function takeFrame() {
	const crlf = buffer.indexOf('\r\n\r\n');
	const lf = buffer.indexOf('\n\n');
	let end;
	let separator;
	if (crlf !== -1 && (lf === -1 || crlf <= lf)) {
		end = crlf;
		separator = 4;
	} else if (lf !== -1) {
		end = lf;
		separator = 2;
	} else {
		return null;
	}
	const header = buffer.subarray(0, end).toString('utf8');
	const match = /content-length:\s*(\d+)/i.exec(header);
	if (!match) {
		process.stderr.write('invalid content-length\n');
		process.exit(1);
	}
	const length = Number(match[1]);
	const start = end + separator;
	if (buffer.length < start + length) return null;
	const body = buffer.subarray(start, start + length).toString('utf8');
	buffer = buffer.subarray(start + length);
	return JSON.parse(body);
}

function takeLine() {
	const nl = buffer.indexOf(0x0a);
	if (nl < 0) return undefined;
	const line = buffer.subarray(0, nl).toString('utf8').replace(/\r$/, '');
	buffer = buffer.subarray(nl + 1);
	if (!line.trim()) return null;
	return JSON.parse(line);
}

function drain() {
	while (true) {
		if (!decided) {
			let start = 0;
			while (
				start < buffer.length &&
				(buffer[start] === 0x20 ||
					buffer[start] === 0x09 ||
					buffer[start] === 0x0a ||
					buffer[start] === 0x0d)
			) {
				start += 1;
			}
			if (start === buffer.length) {
				buffer = Buffer.alloc(0);
				return;
			}
			if (start > 0) buffer = buffer.subarray(start);
			const head = buffer.subarray(0, Math.min(buffer.length, 20)).toString('utf8').toLowerCase();
			if (head.startsWith('content-length:')) {
				framed = true;
				decided = true;
			} else if (buffer[0] === 0x7b) {
				framed = false;
				decided = true;
			} else if (buffer.length < 20) {
				return;
			} else {
				process.stderr.write('unrecognized mcp message\n');
				process.exit(1);
			}
		}
		const message = framed ? takeFrame() : takeLine();
		if (message === undefined || (message === null && !framed)) {
			if (message === undefined) return;
			continue;
		}
		if (message === null) return;
		enqueue(message);
	}
}

process.stdin.on('data', (chunk) => {
	buffer = Buffer.concat([buffer, chunk]);
	try {
		drain();
	} catch (error) {
		process.stderr.write(`${error instanceof Error ? error.message : 'mcp parse error'}\n`);
		process.exit(1);
	}
});

process.stdin.on('end', () => {
	chain.then(() => process.exit(0));
});

process.stdin.resume();
