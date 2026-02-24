import { json } from '@sveltejs/kit';
import { fetchNamespaceData } from '$lib/server/k8s-fetcher.js';
import type { RequestHandler } from './$types.js';

export const GET: RequestHandler = async ({ params }) => {
	const ns = params.namespace;
	try {
		const data = await fetchNamespaceData(ns);
		return json(data);
	} catch (e) {
		const msg = e instanceof Error ? e.message : String(e);
		return json({ error: `kubectl failed: ${msg}` }, { status: 500 });
	}
};
