<script lang="ts">
	import { page } from '$app/stores';

	let status = $derived($page.status);
	let message = $derived($page.error?.message ?? 'UNKNOWN ERROR');

	let blink = $state(true);
	let frame = $state(0);

	// Blink the "INSERT COIN" text
	$effect(() => {
		const iv = setInterval(() => blink = !blink, 600);
		return () => clearInterval(iv);
	});

	// Animate the skull sprite
	$effect(() => {
		const iv = setInterval(() => frame = (frame + 1) % 2, 500);
		return () => clearInterval(iv);
	});

	const skull0 = [
		'        ████████        ',
		'      ██░░░░░░░░██      ',
		'    ██░░░░░░░░░░░░██    ',
		'    ██░░██░░░░██░░██    ',
		'    ██░░██░░░░██░░██    ',
		'    ██░░░░░░░░░░░░██    ',
		'      ██░░████░░██      ',
		'        ██░░░░██        ',
		'      ████████████      ',
		'    ██░░░░░░░░░░░░██    ',
		'    ██░░██░░░░██░░██    ',
		'      ██████████████    '
	];

	const skull1 = [
		'        ████████        ',
		'      ██▒▒▒▒▒▒▒▒██      ',
		'    ██▒▒▒▒▒▒▒▒▒▒▒▒██    ',
		'    ██▒▒██▒▒▒▒██▒▒██    ',
		'    ██▒▒██▒▒▒▒██▒▒██    ',
		'    ██▒▒▒▒▒▒▒▒▒▒▒▒██    ',
		'      ██▒▒████▒▒██      ',
		'        ██▒▒▒▒██        ',
		'      ████████████      ',
		'    ██▒▒▒▒▒▒▒▒▒▒▒▒██    ',
		'    ██▒▒██▒▒▒▒██▒▒██    ',
		'      ██████████████    '
	];

	let skulls = $derived([skull0, skull1]);

	function retry() {
		window.location.reload();
	}
</script>

<div class="error-screen">
	<div class="crt-overlay"></div>

	<div class="content">
		<pre class="skull" aria-hidden="true">{skulls[frame].join('\n')}</pre>

		<h1 class="game-over">GAME OVER</h1>

		<div class="error-code">
			<span class="err-label">ERR</span>
			<span class="err-num">{status}</span>
		</div>

		<div class="divider">════════════════════════════════</div>

		<div class="error-msg">
			{#if status === 500}
				<p class="line red">> KUBECTL HAS CRASHED!</p>
				<p class="line dim">> {message}</p>
				<p class="line dim">> CHECK YOUR KUBECONFIG</p>
			{:else if status === 404}
				<p class="line red">> NAMESPACE NOT FOUND</p>
				<p class="line dim">> {message}</p>
			{:else}
				<p class="line red">> SYSTEM MALFUNCTION</p>
				<p class="line dim">> {message}</p>
			{/if}
		</div>

		<div class="divider">════════════════════════════════</div>

		<div class="score-line">
			<span class="score-label">HI-SCORE</span>
			<span class="score-val">000000</span>
			<span class="score-label">UPTIME</span>
			<span class="score-val">000000</span>
		</div>

		<button class="retry-btn" class:blink onclick={retry}>
			[ INSERT COIN TO RETRY ]
		</button>

		<div class="hint">
			<span class="key">R</span> RETRY
			<span class="spacer"></span>
			<span class="key">H</span> HOME
		</div>
	</div>
</div>

<svelte:window onkeydown={(e) => {
	if (e.key === 'r' || e.key === 'R') retry();
	if (e.key === 'h' || e.key === 'H') window.location.href = '/';
}} />

<style>
	.error-screen {
		position: fixed;
		inset: 0;
		background: var(--bg, #06080e);
		display: flex;
		align-items: center;
		justify-content: center;
		overflow: hidden;
	}

	.crt-overlay {
		position: absolute;
		inset: 0;
		background:
			repeating-linear-gradient(
				0deg,
				rgba(0, 0, 0, 0.15) 0px,
				rgba(0, 0, 0, 0.15) 1px,
				transparent 1px,
				transparent 3px
			);
		pointer-events: none;
		z-index: 10;
	}

	.content {
		text-align: center;
		z-index: 5;
		padding: 24px;
	}

	.skull {
		font-family: 'Share Tech Mono', 'Courier New', monospace;
		font-size: 10px;
		line-height: 1.1;
		color: var(--red, #ff1744);
		text-shadow: 0 0 8px rgba(255, 23, 68, 0.6);
		margin-bottom: 16px;
		user-select: none;
	}

	.game-over {
		font-family: 'Press Start 2P', monospace;
		font-size: 32px;
		color: var(--red, #ff1744);
		text-shadow:
			0 0 20px rgba(255, 23, 68, 0.8),
			0 0 40px rgba(255, 23, 68, 0.4),
			4px 4px 0 #440008;
		letter-spacing: 4px;
		margin-bottom: 12px;
		animation: shake 0.3s ease-in-out 3;
	}

	.error-code {
		font-family: 'Press Start 2P', monospace;
		margin-bottom: 16px;
	}

	.err-label {
		font-size: 10px;
		color: var(--cyan-dim, #004d55);
		margin-right: 8px;
	}

	.err-num {
		font-size: 24px;
		color: var(--yellow, #ffd600);
		text-shadow: 0 0 12px rgba(255, 214, 0, 0.6);
	}

	.divider {
		font-family: 'Share Tech Mono', monospace;
		color: var(--cyan-dim, #004d55);
		font-size: 10px;
		margin: 12px 0;
		user-select: none;
	}

	.error-msg {
		text-align: left;
		display: inline-block;
		margin-bottom: 8px;
	}

	.line {
		font-family: 'Press Start 2P', monospace;
		font-size: 9px;
		line-height: 2.2;
		letter-spacing: 0.5px;
	}

	.line.red {
		color: var(--red, #ff1744);
		text-shadow: 0 0 6px rgba(255, 23, 68, 0.4);
	}

	.line.dim {
		color: var(--white, #c9d1d9);
		opacity: 0.7;
	}

	.score-line {
		font-family: 'Press Start 2P', monospace;
		font-size: 8px;
		display: flex;
		justify-content: center;
		gap: 12px;
		margin-bottom: 24px;
	}

	.score-label {
		color: var(--cyan-dim, #004d55);
	}

	.score-val {
		color: var(--cyan, #00e5ff);
		text-shadow: 0 0 6px rgba(0, 229, 255, 0.4);
	}

	.retry-btn {
		font-family: 'Press Start 2P', monospace;
		font-size: 11px;
		color: var(--green, #39ff14);
		text-shadow: 0 0 10px rgba(57, 255, 20, 0.5);
		background: none;
		border: 2px solid var(--green-dim, #1a7a0a);
		padding: 10px 24px;
		cursor: pointer;
		letter-spacing: 1px;
		transition: all 0.15s;
		display: block;
		margin: 0 auto 16px;
	}

	.retry-btn:hover {
		background: rgba(57, 255, 20, 0.1);
		border-color: var(--green, #39ff14);
		box-shadow: 0 0 20px rgba(57, 255, 20, 0.3);
	}

	.retry-btn.blink {
		opacity: 1;
	}

	.retry-btn:not(.blink) {
		opacity: 0.4;
	}

	.hint {
		font-family: 'Press Start 2P', monospace;
		font-size: 7px;
		color: var(--cyan-dim, #004d55);
		display: flex;
		justify-content: center;
		align-items: center;
		gap: 6px;
	}

	.key {
		border: 1px solid var(--cyan-dim, #004d55);
		padding: 2px 5px;
		font-size: 7px;
		color: var(--cyan, #00e5ff);
	}

	.spacer {
		width: 16px;
	}

	@keyframes shake {
		0%, 100% { transform: translateX(0); }
		25% { transform: translateX(-4px); }
		75% { transform: translateX(4px); }
	}
</style>
