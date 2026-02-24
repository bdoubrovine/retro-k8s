import { fetchNamespaces } from '$lib/server/k8s-fetcher.js';
import type { LayoutServerLoad } from './$types.js';

export const load: LayoutServerLoad = async () => {
	try {
		const namespaces = await fetchNamespaces();
		return { namespaces };
	} catch {
		return { namespaces: [] };
	}
};
