import { describe, expect, it } from 'vitest';
import { isCorrect, nextQuestion, QUESTIONS, quizBonus } from './quiz';
import { SPECIES } from './species';
import { RULES } from './constants';

describe('safety-stop quiz', () => {
	it('has a well-formed question bank', () => {
		const ids = QUESTIONS.map((q) => q.id);
		expect(new Set(ids).size).toBe(ids.length);
		const species = new Set(SPECIES.map((s) => s.id));
		for (const q of QUESTIONS) {
			expect(q.choices.length, q.id).toBe(3);
			expect(new Set(q.choices).size, q.id).toBe(3);
			expect(q.answer, q.id).toBeGreaterThanOrEqual(0);
			expect(q.answer, q.id).toBeLessThan(q.choices.length);
			if (q.speciesId !== null) expect(species.has(q.speciesId), q.id).toBe(true);
		}
	});

	it('has a question for every species, and enough general ones for any dive', () => {
		for (const s of SPECIES)
			expect(
				QUESTIONS.some((q) => q.speciesId === s.id),
				s.id
			).toBe(true);
		expect(QUESTIONS.filter((q) => q.speciesId === null).length).toBeGreaterThanOrEqual(
			RULES.quiz.maxAnswers
		);
	});

	it("doesn't always put the right answer in the same place", () => {
		const positions = new Set(QUESTIONS.map((q) => q.answer));
		expect(positions).toEqual(new Set([0, 1, 2]));
	});

	it('asks about the latest photographed species first, then about diving', () => {
		const first = nextQuestion(['giant-clam', 'day-octopus'], []);
		expect(first?.speciesId).toBe('day-octopus');
		const second = nextQuestion(['giant-clam', 'day-octopus'], [first!.id]);
		expect(second?.speciesId).toBe('giant-clam');
		const third = nextQuestion(['giant-clam', 'day-octopus'], [first!.id, second!.id], () => 0);
		expect(third?.speciesId).toBeNull();
		expect(
			nextQuestion(
				[],
				QUESTIONS.map((q) => q.id)
			)
		).toBeNull();
	});

	it('scores only correct answers', () => {
		const q = QUESTIONS[0];
		const right = { tMs: 0, questionId: q.id, choice: q.answer };
		const wrong = { ...right, choice: (q.answer + 1) % 3 };
		expect(isCorrect(right)).toBe(true);
		expect(isCorrect(wrong)).toBe(false);
		expect(isCorrect({ ...right, questionId: 'nope' })).toBe(false);
		expect(quizBonus([right, wrong])).toBe(RULES.quiz.correctBonus);
	});
});
