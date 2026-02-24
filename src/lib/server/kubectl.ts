import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const callTimestamps: number[] = [];
let totalCalls = 0;

function recordCall() {
	callTimestamps.push(Date.now());
	totalCalls++;
}

// --- TTL Cache ---
interface CacheEntry {
	data: string;
	expiresAt: number;
}

const cache = new Map<string, CacheEntry>();
let cacheHits = 0;

function getCacheKey(args: string[]): string {
	return args.join('\0');
}

export function getKubectlStats(): { callsPerMinute: number; totalCalls: number; cacheHits: number } {
	const cutoff = Date.now() - 60_000;
	while (callTimestamps.length > 0 && callTimestamps[0] < cutoff) {
		callTimestamps.shift();
	}
	return { callsPerMinute: callTimestamps.length, totalCalls, cacheHits };
}

export async function kubectl(args: string[], timeoutMs = 5000, cacheTtlMs = 0): Promise<string> {
	if (cacheTtlMs > 0) {
		const key = getCacheKey(args);
		const entry = cache.get(key);
		if (entry && entry.expiresAt > Date.now()) {
			cacheHits++;
			return entry.data;
		}
	}

	recordCall();
	const { stdout } = await execFileAsync('kubectl', args, {
		timeout: timeoutMs,
		maxBuffer: 10 * 1024 * 1024
	});

	if (cacheTtlMs > 0) {
		cache.set(getCacheKey(args), { data: stdout, expiresAt: Date.now() + cacheTtlMs });
	}

	return stdout;
}

export async function kubectlJSON<T = unknown>(args: string[], cacheTtlMs = 0): Promise<T> {
	const raw = await kubectl([...args, '-o', 'json'], 5000, cacheTtlMs);
	return JSON.parse(raw) as T;
}

export async function kubectlSafe<T = unknown>(args: string[], fallback: T, cacheTtlMs = 0): Promise<T> {
	try {
		return await kubectlJSON<T>(args, cacheTtlMs);
	} catch {
		return fallback;
	}
}
