import { json } from '@sveltejs/kit';
import { getKubectlStats } from '$lib/server/kubectl.js';

export const GET = () => {
	return json(getKubectlStats());
};
