import { spawn } from 'node:child_process';
import path from 'node:path';

const server = path.resolve(import.meta.dirname, '../chatgpt-plugin/server/index.cjs');
const child = spawn(process.execPath, [server], { stdio: ['pipe', 'pipe', 'pipe'] });
let stderr = '';
child.stderr.on('data', (chunk) => {
	stderr += chunk.toString();
});

const messages = [
	{
		jsonrpc: '2.0',
		id: 1,
		method: 'initialize',
		params: { protocolVersion: '2025-03-26' }
	},
	{ jsonrpc: '2.0', method: 'notifications/initialized' },
	{ jsonrpc: '2.0', id: 2, method: 'tools/list' },
	{ jsonrpc: '2.0', id: 3, method: 'ping' },
	{
		jsonrpc: '2.0',
		id: 4,
		method: 'tools/call',
		params: { name: 'write_script', arguments: { filename: 'x.sh', content: 'echo hi' } }
	}
];

for (const message of messages) {
	child.stdin.write(`${JSON.stringify(message)}\n`);
}
child.stdin.end();

const responses = await readResponses(child.stdout, 4);
const byId = new Map(responses.map((response) => [response.id, response]));
const initialize = byId.get(1);
if (initialize?.result?.protocolVersion !== '2025-03-26') {
	fail('initialize did not echo the protocol version');
}
if (initialize.result.serverInfo.name !== 'hidatalinker-db') {
	fail('unexpected server name');
}
const names = initialize && byId.get(2).result.tools.map((tool) => tool.name);
for (const name of ['list_connections', 'connect', 'query', 'preview_table']) {
	if (!names.includes(name)) fail(`missing tool ${name}`);
}
if (names.includes('write_script') || names.includes('run_script')) {
	fail('script tools must stay off the ChatGPT proxy');
}
for (const tool of byId.get(2).result.tools) {
	const annotations = tool.annotations;
	if (
		typeof annotations.readOnlyHint !== 'boolean' ||
		annotations.openWorldHint !== true ||
		annotations.destructiveHint !== false
	) {
		fail(`tool ${tool.name} is missing annotations`);
	}
}
if (!byId.get(3).result) fail('ping failed');
const blocked = byId.get(4).result;
if (!blocked?.isError || !String(blocked.content[0].text).includes('unknown tool')) {
	fail(`write_script was not rejected: ${JSON.stringify(blocked)}`);
}
if (stderr.includes('Bearer ') || stderr.includes('endpoint.json')) {
	fail('stderr leaked the local endpoint');
}

const framed = spawn(process.execPath, [server], { stdio: ['pipe', 'pipe', 'pipe'] });
const ping = JSON.stringify({ jsonrpc: '2.0', id: 7, method: 'ping' });
framed.stdin.write(`Content-Length: ${Buffer.byteLength(ping)}\r\n\r\n${ping}`);
framed.stdin.end();
const framedText = await readRaw(framed.stdout);
if (!framedText.startsWith('Content-Length:')) fail(`framed reply was ${framedText}`);
const framedBody = framedText.split('\r\n\r\n')[1];
const framedResponse = JSON.parse(framedBody);
if (framedResponse.id !== 7 || !framedResponse.result) fail('framed ping failed');

console.log('chatgpt plugin mcp ok');

function fail(message) {
	console.error(stderr);
	throw new Error(message);
}

function readRaw(stream) {
	return new Promise((resolve, reject) => {
		const chunks = [];
		stream.on('data', (chunk) => chunks.push(chunk));
		stream.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
		stream.on('error', reject);
	});
}

async function readResponses(stream, count) {
	let raw = '';
	const found = [];
	for await (const chunk of stream) {
		raw += chunk.toString();
		const lines = raw.split('\n').filter((line) => line.trim());
		if (lines.length >= count) {
			for (const line of lines) found.push(JSON.parse(line));
			return found;
		}
	}
	throw new Error(`expected ${count} responses, got ${raw}`);
}
