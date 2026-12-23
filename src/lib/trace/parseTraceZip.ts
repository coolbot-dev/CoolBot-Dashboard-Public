import { unzip } from 'fflate';
import type { ClientTraceSnapshot } from './types';

export interface TraceManifest {
	feedbackId?: string;
	submitterUserId?: string;
	createdAt?: string;
	windowMs?: number;
	sinceMs?: number;
	files?: string[];
	lineCounts?: Record<string, number>;
}

export interface ParsedFeedbackTrace {
	fileName: string;
	manifest: TraceManifest | null;
	clientTrace: ClientTraceSnapshot | null;
	ringBuffer: string;
	botLog: string;
	apiLog: string;
	/** All text files keyed by zip entry name */
	files: Record<string, string>;
}

function decodeUtf8(bytes: Uint8Array): string {
	return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
}

function findFileKey(files: Record<string, string>, pattern: RegExp): string | null {
	const keys = Object.keys(files);
	for (const key of keys) {
		const base = key.split('/').pop() ?? key;
		if (pattern.test(base)) return key;
	}
	return null;
}

export async function parseTraceZipFile(file: File): Promise<ParsedFeedbackTrace> {
	const buffer = await file.arrayBuffer();
	return parseTraceZipBytes(new Uint8Array(buffer), file.name);
}

export async function parseTraceZipBytes(
	data: Uint8Array,
	fileName: string
): Promise<ParsedFeedbackTrace> {
	const entries = await new Promise<Record<string, Uint8Array>>((resolve, reject) => {
		unzip(data, (err, result) => {
			if (err) reject(err);
			else resolve(result);
		});
	});

	const files: Record<string, string> = {};
	for (const [path, bytes] of Object.entries(entries)) {
		const normalized = path.replace(/\\/g, '/');
		if (normalized.endsWith('/')) continue;
		files[normalized] = decodeUtf8(bytes);
	}

	let manifest: TraceManifest | null = null;
	const manifestKey = findFileKey(files, /^manifest\.json$/i);
	if (manifestKey) {
		try {
			manifest = JSON.parse(files[manifestKey]) as TraceManifest;
		} catch {
			manifest = null;
		}
	}

	let clientTrace: ClientTraceSnapshot | null = null;
	const clientKey = findFileKey(files, /^client-trace\.json$/i);
	if (clientKey) {
		try {
			clientTrace = JSON.parse(files[clientKey]) as ClientTraceSnapshot;
		} catch {
			clientTrace = null;
		}
	}

	const ringKey = findFileKey(files, /^ring-buffer\.txt$/i);
	const botKey = findFileKey(files, /^Bot-.*\.log\.tail\.txt$/i);
	const apiKey = findFileKey(files, /^API-.*\.log\.tail\.txt$/i);

	return {
		fileName,
		manifest,
		clientTrace,
		ringBuffer: ringKey ? files[ringKey] : '',
		botLog: botKey ? files[botKey] : '',
		apiLog: apiKey ? files[apiKey] : '',
		files
	};
}
