<script lang="ts">
	import {
		ADJECTIVES,
		ANIMALS,
		formatHandle,
		handleNumber,
		parseHandle
	} from '#lib/sim/handles.ts';

	/**
	 * Pick a diver name from the shared word lists: an adjective, an animal and a number.
	 * Only these words are allowed (the server checks the same lists), so the public
	 * leaderboard never shows free text. The number is rolled rather than typed, which keeps
	 * two divers from ending up with the same name by picking the same "lucky" number.
	 */
	interface Props {
		handle: string;
		disabled?: boolean;
		onchange: (handle: string) => void;
	}

	let { handle, disabled = false, onchange }: Props = $props();

	const parts = $derived(
		parseHandle(handle) ?? { adjective: ADJECTIVES[0], animal: ANIMALS[0], number: 42 }
	);

	function set(change: Partial<typeof parts>) {
		onchange(formatHandle({ ...parts, ...change }));
	}
</script>

<div class="picker">
	<label>
		<span class="sr">Adjective</span>
		<select
			value={parts.adjective}
			{disabled}
			onchange={(e) => set({ adjective: e.currentTarget.value })}
		>
			{#each ADJECTIVES as word (word)}
				<option value={word}>{word}</option>
			{/each}
		</select>
	</label>
	<label>
		<span class="sr">Animal</span>
		<select
			value={parts.animal}
			{disabled}
			onchange={(e) => set({ animal: e.currentTarget.value })}
		>
			{#each ANIMALS as word (word)}
				<option value={word}>{word}</option>
			{/each}
		</select>
	</label>
	<span class="number" aria-label="Number">{parts.number}</span>
	<button
		type="button"
		class="roll"
		{disabled}
		title="Roll a new number"
		aria-label="Roll a new number"
		onclick={() => set({ number: handleNumber() })}
	>
		⟳
	</button>
</div>

<style>
	.picker {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
		font-family: ui-monospace, Menlo, monospace;
	}
	select {
		max-width: 9.5rem;
		padding: 0.25rem 0.35rem;
		border: 1px solid rgb(94 234 212 / 0.35);
		border-radius: 6px;
		background: rgb(4 20 28 / 0.8);
		color: #e6fbff;
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}
	select:focus-visible,
	.roll:focus-visible {
		outline: 2px solid #5eead4;
		outline-offset: 1px;
	}
	.number {
		min-width: 1.6rem;
		font-weight: 600;
		text-align: center;
	}
	.roll {
		padding: 0.1rem 0.4rem;
		border: 0;
		border-radius: 6px;
		background: none;
		color: #5eead4;
		font: inherit;
		font-size: 1.05rem;
		cursor: pointer;
	}
	.roll:hover:not(:disabled) {
		background: rgb(94 234 212 / 0.12);
	}
	:disabled {
		cursor: progress;
		opacity: 0.6;
	}
	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
</style>
