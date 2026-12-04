<script lang="ts">
	import { fly } from 'svelte/transition';
	import type { DiveSession } from '#lib/game/session.svelte.ts';
	import { RULES } from '#lib/sim/constants.ts';
	import { nextQuestion, type QuizQuestion } from '#lib/sim/quiz.ts';

	interface Props {
		session: DiveSession;
		/** Touch device: tap the answers instead of pressing 1–3. */
		touch?: boolean;
	}

	let { session, touch = false }: Props = $props();

	/**
	 * The safety-stop quiz: while the stop timer runs, a few questions about the animals
	 * photographed on this dive (or about diving). Answer with 1–3 (the mouse is steering)
	 * or by tapping. Each right answer adds a small bonus; a wrong one costs nothing and
	 * shows why.
	 */
	const FEEDBACK_MS = 4500;

	let current = $state.raw<QuizQuestion | null>(null);
	let feedback = $state.raw<{ choice: number; correct: boolean } | null>(null);

	// Ask the next question whenever the quiz is open and nothing is on screen.
	$effect(() => {
		if (!session.quizOpen || current || feedback) return;
		current = nextQuestion(
			session.logged,
			session.quiz.map((a) => a.questionId)
		);
	});
	// The stop completed (or the diver surfaced) mid-question: put it away.
	$effect(() => {
		if (!session.quizOpen && current && !feedback) current = null;
	});

	function answer(choice: number) {
		if (!current || feedback) return;
		const correct = session.answerQuiz(current.id, choice);
		if (correct === null) return;
		feedback = { choice, correct };
		setTimeout(() => {
			feedback = null;
			current = null;
		}, FEEDBACK_MS);
	}

	function onKey(e: KeyboardEvent) {
		const n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1];
		if (!n || !current || e.repeat) return;
		const choice = Number(n) - 1;
		if (choice < current.choices.length) answer(choice);
	}

	const number = $derived(session.quiz.length + (feedback ? 0 : 1));
</script>

<svelte:window onkeydown={onKey} />

{#if current}
	<section class="quiz" transition:fly={{ x: -40, duration: 250 }} aria-live="polite">
		<header>
			<span>Safety-stop quiz · {number} of {RULES.quiz.maxAnswers}</span>
			<span>+{RULES.quiz.correctBonus} if right</span>
		</header>
		<h3>{current.question}</h3>
		<ol>
			{#each current.choices as choice, i (i)}
				{@const isAnswer = i === current.answer}
				{@const picked = feedback?.choice === i}
				<li>
					<button
						type="button"
						disabled={!!feedback}
						class:right={feedback && isAnswer}
						class:wrong={feedback && picked && !isAnswer}
						onclick={() => answer(i)}
					>
						<kbd>{feedback && isAnswer ? '✓' : feedback && picked ? '✕' : i + 1}</kbd>
						{choice}
					</button>
				</li>
			{/each}
		</ol>
		{#if feedback}
			<p class="result" class:good={feedback.correct}>
				<b>{feedback.correct ? `Right! +${RULES.quiz.correctBonus}` : 'Not quite.'}</b>
				{current.explain}
			</p>
		{:else}
			<p class="hint">
				{touch ? 'Tap an answer' : 'Press 1, 2 or 3'} · keep holding the stop at 5 m
			</p>
		{/if}
	</section>
{/if}

<style>
	.quiz {
		position: absolute;
		top: max(1rem, env(safe-area-inset-top));
		left: max(1rem, env(safe-area-inset-left));
		display: grid;
		gap: 0.55rem;
		width: min(21rem, calc(100vw - 2rem));
		padding: 0.85rem 0.95rem 0.9rem;
		border-radius: 14px;
		background: rgb(4 20 28 / 0.82);
		border: 1px solid rgb(143 233 220 / 0.25);
		backdrop-filter: blur(8px);
		color: #e6fbff;
		font-family: system-ui, sans-serif;
	}
	header {
		display: flex;
		justify-content: space-between;
		gap: 0.5rem;
		color: #8fe9dc;
		font-size: 0.68rem;
		font-weight: 700;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}
	h3 {
		margin: 0;
		font-size: 0.98rem;
		line-height: 1.35;
	}
	ol {
		display: grid;
		gap: 0.35rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	button {
		display: flex;
		align-items: center;
		gap: 0.55rem;
		width: 100%;
		padding: 0.45rem 0.6rem;
		border: 1px solid rgb(230 251 255 / 0.14);
		border-radius: 9px;
		background: rgb(230 251 255 / 0.05);
		color: inherit;
		font: inherit;
		font-size: 0.88rem;
		line-height: 1.3;
		text-align: left;
		cursor: pointer;
	}
	button:hover:not(:disabled) {
		background: rgb(230 251 255 / 0.12);
	}
	button:disabled {
		cursor: default;
		opacity: 0.55;
	}
	button.right,
	button.wrong {
		opacity: 1;
	}
	button.right {
		border-color: #0aac23;
		background: rgb(10 172 35 / 0.2);
	}
	button.wrong {
		border-color: #dc3c3d;
		background: rgb(220 60 61 / 0.18);
	}
	kbd {
		flex: none;
		display: grid;
		place-items: center;
		width: 1.4rem;
		height: 1.4rem;
		border-radius: 6px;
		background: rgb(230 251 255 / 0.14);
		font:
			700 0.78rem/1 ui-monospace,
			monospace;
	}
	.right kbd {
		background: #0aac23;
		color: #fff;
	}
	.wrong kbd {
		background: #dc3c3d;
		color: #fff;
	}
	.result,
	.hint {
		margin: 0;
		font-size: 0.82rem;
		line-height: 1.45;
		color: rgb(230 251 255 / 0.8);
	}
	.result b {
		display: block;
		color: #fcd34d;
	}
	.result.good b {
		color: #5eead4;
	}
	.hint {
		color: rgb(230 251 255 / 0.55);
		font-size: 0.75rem;
	}
</style>
