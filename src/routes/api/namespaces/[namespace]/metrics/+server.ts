import { json } from '@sveltejs/kit';
import { fetchMetrics } from '$lib/server/k8s-fetcher.js';
import type { RequestHandler } from './$types.js';

export const GET: RequestHandler = async ({ params }) => {
	const ns = params.namespace;
	try {
		const metrics = await fetchMetrics(ns);
		return json(metrics);
	} catch (e) {
		const msg = e instanceof Error ? e.message : String(e);
		return json({ error: `kubectl metrics failed: ${msg}` }, { status: 500 });
	}
};
