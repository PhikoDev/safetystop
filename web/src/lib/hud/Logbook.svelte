<script lang="ts">
	import {
		fetchLeaderboard,
		submitDive,
		type DiveAccepted,
		type Leaderboard,
		type ValidationError
	} from '#lib/api/client.ts';
	import { loadHandle, saveHandle } from '#lib/game/handle.ts';
	import type { DiveSession } from '#lib/game/session.svelte.ts';
	import { buildDiveLog, REJECTION_MESSAGES } from '#lib/sim/divelog.ts';
	import { generateHandle } from '#lib/sim/handles.ts';

	interface Props {
		session: DiveSession;
	}

	let { session }: Props = $props();

	type Status = 'idle' | 'sending' | 'accepted' | 'rejected' | 'offline';

	let handle = $state(loadHandle());
	let status = $state<Status>('idle');
	let accepted = $state.raw<DiveAccepted | null>(null);
	let errors = $state.raw<ValidationError[]>([]);
	let board = $state.raw<Leaderboard | null>(null);

	function reroll() {
		handle = generateHandle();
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
				dive: session.dive,
				score: session.score
			},
			handle
		);
		const result = await submitDive(log);
		if (result.kind === 'accepted') {
			accepted = result.dive;
			status = 'accepted';
			board = await fetchLeaderboard({ seed: session.seed, challenge: session.challenge });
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
		{#if board?.entries.length}
			<ol class="board">
				{#each board.entries as entry (entry.diveId)}
					<li class:me={entry.handle === handle}>
						<span class="rank">{entry.rank}</span>
						<span class="name">{entry.handle}</span>
						<span class="pts">{entry.score}</span>
					</li>
				{/each}
			</ol>
		{/if}
	{:else}
		<p class="who">
			Logging as <b>{handle}</b>
			<button type="button" class="link" onclick={reroll} disabled={status === 'sending'}>
				new name
			</button>
		</p>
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
	.who b {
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
		margin-left: 0.4rem;
		padding: 0;
		border: 0;
		background: none;
		color: #5eead4;
		text-decoration: underline;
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
	.board {
		display: grid;
		gap: 0.15rem;
		width: 100%;
		margin: 0.25rem 0 0;
		padding: 0;
		list-style: none;
		font-variant-numeric: tabular-nums;
	}
	.board li {
		display: grid;
		grid-template-columns: 2rem 1fr auto;
		padding: 0.2rem 0.5rem;
		border-radius: 6px;
		text-align: left;
	}
	.board li.me {
		background: rgb(94 234 212 / 0.18);
	}
	.rank {
		opacity: 0.6;
	}
	.name {
		font-family: ui-monospace, Menlo, monospace;
	}
	.pts {
		color: #5eead4;
	}
</style>
