<script lang="ts">
	import { resolve } from '$app/paths';
	import { submitDive, type DiveAccepted, type ValidationError } from '#lib/api/client.ts';
	import { loadHandle, saveHandle } from '#lib/game/handle.ts';
	import type { DiveSession } from '#lib/game/session.svelte.ts';
	import { buildDiveLog, REJECTION_MESSAGES } from '#lib/sim/divelog.ts';
	import HandlePicker from './HandlePicker.svelte';

	interface Props {
		session: DiveSession;
	}

	let { session }: Props = $props();

	type Status = 'idle' | 'sending' | 'accepted' | 'rejected' | 'offline';

	let handle = $state(loadHandle());
	let status = $state<Status>('idle');
	let accepted = $state.raw<DiveAccepted | null>(null);
	let errors = $state.raw<ValidationError[]>([]);

	function rename(next: string) {
		handle = next;
		saveHandle(handle);
	}

	async function submit() {
		status = 'sending';
		const log = buildDiveLog(
			{
				seed: session.seed,
				challenge: session.challenge,
				samplesCm: session.samplesCm,
				photos: session.photos,
				quiz: session.quiz,
				dive: session.dive,
				score: session.score
			},
			handle
		);
		const result = await submitDive(log);
		if (result.kind === 'accepted') {
			accepted = result.dive;
			status = 'accepted';
		} else if (result.kind === 'rejected') {
			errors = result.errors;
			status = 'rejected';
		} else {
			status = 'offline';
		}
	}

	const messages = $derived([
		...new Set(errors.map((e) => REJECTION_MESSAGES[e.code] ?? `Rejected (${e.code}).`))
	]);
</script>

<section class="logbook" aria-live="polite">
	{#if status === 'accepted' && accepted}
		<p class="verdict good">
			✓ Verified: <b>#{accepted.rank}</b> of {accepted.divers}
			{accepted.divers === 1 ? 'diver' : 'divers'} on {session.challenge
				? "today's reef"
				: 'this reef'}
		</p>
		<p class="logged">Logged as <b>{handle}</b></p>
		<!-- A new tab, so the dive's results stay here (and it works inside an embed). -->
		<a
			class="link"
			href={session.challenge
				? resolve('/leaderboard/[[view]]', {})
				: resolve('/leaderboard/[[view]]', { view: 'all' })}
			target="_blank"
			rel="noopener"
		>
			See the leaderboard ↗
		</a>
	{:else}
		<div class="who">
			<span>Your diver name</span>
			<HandlePicker {handle} disabled={status === 'sending'} onchange={rename} />
		</div>
		<button type="button" class="submit" onclick={submit} disabled={status === 'sending'}>
			{status === 'sending' ? 'Checking your dive log…' : 'Submit to the leaderboard'}
		</button>
		{#if status === 'rejected'}
			<div class="verdict bad">
				<p>The dive centre couldn't verify this dive:</p>
				<ul>
					{#each messages as message (message)}
						<li>{message}</li>
					{/each}
				</ul>
			</div>
		{:else if status === 'offline'}
			<p class="verdict">Couldn't reach the leaderboard. Your dive is still here; try again.</p>
		{/if}
	{/if}
</section>

<style>
	.logbook {
		display: grid;
		justify-items: center;
		gap: 0.5rem;
		width: min(24rem, 90vw);
		padding: 0.9rem 1rem;
		border-radius: 14px;
		background: rgb(4 20 28 / 0.55);
		font-size: 0.9rem;
	}
	p {
		margin: 0;
	}
	.who {
		display: grid;
		justify-items: center;
		gap: 0.3rem;
	}
	.who > span {
		font-size: 0.8rem;
		opacity: 0.7;
	}
	.logged b {
		font-family: ui-monospace, Menlo, monospace;
	}
	button {
		font: inherit;
		cursor: pointer;
	}
	button:disabled {
		cursor: progress;
		opacity: 0.6;
	}
	.link {
		color: #5eead4;
	}
	.submit {
		padding: 0.55rem 1.2rem;
		border: 0;
		border-radius: 999px;
		background: #5eead4;
		color: #053241;
		font-weight: 600;
	}
	.verdict.good {
		color: #5eead4;
	}
	.verdict.bad {
		color: #fca5a5;
		text-align: left;
	}
	.verdict ul {
		margin: 0.3rem 0 0;
		padding-left: 1.1rem;
	}
</style>
