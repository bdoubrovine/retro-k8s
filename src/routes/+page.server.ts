import { error } from '@sveltejs/kit';
import { fetchNamespaceData } from '$lib/server/k8s-fetcher.js';
import type { PageServerLoad } from './$types.js';

export const load: PageServerLoad = async ({ url, parent }) => {
	const { namespaces } = await parent();
	const ns = url.searchParams.get('ns') ?? namespaces[0] ?? 'default';
	try {
		const data = await fetchNamespaceData(ns);
		return { nsData: data, selectedNs: ns };
	} catch (e) {
		const msg = e instanceof Error ? e.message : String(e);
		error(500, `kubectl failed for namespace "${ns}": ${msg}`);
	}
};
