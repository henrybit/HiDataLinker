import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const pluginRoot = path.join(root, 'chatgpt-plugin');
const outDir = path.join(root, 'dist');
const zipPath = path.join(outDir, 'hidatalinker-chatgpt-1.4.0.zip');

const plugin = JSON.parse(fs.readFileSync(path.join(pluginRoot, 'plugin.json'), 'utf8'));
const iface = plugin.extensions['com.openai'].interface;
assertLimit('displayName', iface.displayName, 30);
assertLimit('shortDescription', iface.shortDescription, 30);
assertLimit('description', plugin.description, 1024);
assertLimit('longDescription', iface.longDescription, 4000);
for (const prompt of iface.defaultPrompt) {
	assertLimit('defaultPrompt', prompt, 128);
	if (prompt.includes('@')) throw new Error(`starter prompt contains @: ${prompt}`);
}
const zh = plugin.extensions['com.openai'].publication.translations['zh-CN'];
assertLimit('zh-CN subtitle', zh.subtitle, 30);
assertLimit('zh-CN description', zh.description, 4000);

const skill = fs.readFileSync(path.join(pluginRoot, 'skills/hidatalinker-db/SKILL.md'), 'utf8');
const front = skill.split('---')[1];
const description = /description:\s*>([\s\S]*?)\n---/.exec(skill)?.[1];
if (!description) throw new Error('skill description is missing');
const skillDescription = description
	.split('\n')
	.map((line) => line.trim())
	.filter(Boolean)
	.join(' ');
assertLimit('skill description', skillDescription, 1024);
if (!front.includes('name: hidatalinker-db')) throw new Error('skill name missing');
if (`${plugin.name}:hidatalinker-db`.length > 64) throw new Error('skill identity is too long');

const contrastLight = contrast(iface.brandColor, '#FFFFFF');
const contrastDark = contrast(iface.brandColorDark, '#212121');
if (contrastLight < 2) throw new Error(`brandColor contrast ${contrastLight} is below 2`);
if (contrastDark < 2) throw new Error(`brandColorDark contrast ${contrastDark} is below 2`);

for (const relative of [
	'assets/icon.png',
	'assets/icon-dark.png',
	'assets/logo.png',
	'assets/logo-dark.png',
	'skills/hidatalinker-db/assets/icon.png'
]) {
	const size = pngSize(path.join(pluginRoot, relative));
	if (size.width !== size.height || size.width < 48 || size.width > 4096) {
		throw new Error(`${relative} is ${size.width}x${size.height}`);
	}
}

fs.mkdirSync(outDir, { recursive: true });
fs.rmSync(zipPath, { force: true });
execFileSync(
	'zip',
	[
		'-r',
		'-X',
		zipPath,
		'plugin.json',
		'mcp.json',
		'assets',
		'server',
		'skills',
		'-x',
		'*.DS_Store'
	],
	{ cwd: pluginRoot, stdio: 'inherit' }
);

const listing = execFileSync('unzip', ['-Z1', zipPath], { encoding: 'utf8' })
	.split('\n')
	.filter(Boolean);
if (!listing.includes('plugin.json')) throw new Error('plugin.json is not at the ZIP root');
if (listing.some((entry) => entry.includes('\\') || entry.split('/').includes('..'))) {
	throw new Error('ZIP path is unsafe');
}
for (const required of [
	'plugin.json',
	'mcp.json',
	'server/index.cjs',
	'skills/hidatalinker-db/SKILL.md',
	'assets/logo.png',
	'assets/icon.png'
]) {
	if (!listing.includes(required)) throw new Error(`ZIP is missing ${required}`);
}

console.log(zipPath);

function hasControlCharacter(value) {
	for (const char of value) {
		const code = char.codePointAt(0);
		if (code <= 31 || code === 127) return true;
	}
	return false;
}

function assertLimit(label, value, max) {
	if (typeof value !== 'string' || value.length === 0 || value.length > max) {
		throw new Error(`${label} length ${value ? value.length : 0} exceeds ${max}`);
	}
	if (label !== 'longDescription' && label !== 'zh-CN description' && hasControlCharacter(value)) {
		throw new Error(`${label} contains a control character`);
	}
}

function contrast(hex, other) {
	const lighter = Math.max(luminance(hex), luminance(other));
	const darker = Math.min(luminance(hex), luminance(other));
	return (lighter + 0.05) / (darker + 0.05);
}

function luminance(hex) {
	const value = Number.parseInt(hex.slice(1), 16);
	const channels = [(value >> 16) & 255, (value >> 8) & 255, value & 255].map((channel) => {
		const srgb = channel / 255;
		return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function pngSize(file) {
	const buf = fs.readFileSync(file);
	if (buf.subarray(12, 16).toString('ascii') !== 'IHDR') {
		throw new Error(`${file} is not a PNG`);
	}
	return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}
