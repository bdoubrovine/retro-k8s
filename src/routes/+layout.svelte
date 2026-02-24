<script lang="ts">
	let { children } = $props();
</script>

<svelte:head>
	<title>K8S NAMESPACE MAP</title>
</svelte:head>

{@render children()}

<style>
	:global(*) {
		margin: 0;
		padding: 0;
		box-sizing: border-box;
	}

	:global(:root) {
		--bg: #06080e;
		--bg-panel: #0a0e17;
		--border: #141e2e;
		--green: #39ff14;
		--green-dim: #1a7a0a;
		--cyan: #00e5ff;
		--cyan-dim: #004d55;
		--red: #ff1744;
		--yellow: #ffd600;
		--magenta: #e040fb;
		--orange: #ff6d00;
		--blue: #448aff;
		--purple: #b388ff;
		--white: #c9d1d9;
		--pixel: 2px;
	}

	:global(body) {
		background: var(--bg);
		color: var(--white);
		font-family: 'Share Tech Mono', monospace;
		overflow: hidden;
		height: 100vh;
		width: 100vw;
	}

	:global(body::after) {
		content: '';
		position: fixed;
		top: 0;
		left: 0;
		right: 0;
		bottom: 0;
		background: repeating-linear-gradient(
			0deg,
			rgba(0, 0, 0, 0.12) 0px,
			rgba(0, 0, 0, 0.12) 1px,
			transparent 1px,
			transparent 3px
		);
		pointer-events: none;
		z-index: 9999;
	}

	:global(::-webkit-scrollbar) {
		width: 3px;
	}
	:global(::-webkit-scrollbar-track) {
		background: var(--bg);
	}
	:global(::-webkit-scrollbar-thumb) {
		background: var(--cyan-dim);
	}
</style>
