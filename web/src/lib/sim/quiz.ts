/**
 * The safety-stop quiz (spec/RULES.md § Safety-stop quiz): a few questions during the stop,
 * about the animals photographed on this dive or about diving itself. The questions and
 * answers are shared with the server in spec/quiz.json.
 */
import bank from '../../../../spec/quiz.json';
import { RULES } from './constants';

export interface QuizQuestion {
	id: string;
	/** The species it's about: only asked once that species has been photographed. */
	speciesId: string | null;
	question: string;
	choices: string[];
	/** Index of the correct choice. */
	answer: number;
	/** Shown after answering: why that's the answer. */
	explain: string;
}

export interface QuizAnswer {
	/** Game-ms when it was answered (during the stop). */
	tMs: number;
	questionId: string;
	/** Index of the chosen option. */
	choice: number;
}

export const QUESTIONS: readonly QuizQuestion[] = bank.questions;

const byId = new Map(QUESTIONS.map((q) => [q.id, q]));

export function question(id: string): QuizQuestion | undefined {
	return byId.get(id);
}

export function isCorrect(a: QuizAnswer): boolean {
	return question(a.questionId)?.answer === a.choice;
}

export function quizBonus(answers: readonly QuizAnswer[]): number {
	return RULES.quiz.correctBonus * answers.filter(isCorrect).length;
}

/**
 * The next question to ask: one about a species photographed on this dive if there's one
 * left (the most recent photo first, so it's fresh in mind), otherwise a diving question.
 * `random` picks among the diving questions, so repeat dives see different ones.
 */
export function nextQuestion(
	photographed: readonly string[],
	asked: readonly string[],
	random: () => number = Math.random
): QuizQuestion | null {
	const fresh = (q: QuizQuestion) => !asked.includes(q.id);
	for (const speciesId of [...photographed].reverse()) {
		const q = QUESTIONS.find((x) => x.speciesId === speciesId && fresh(x));
		if (q) return q;
	}
	const general = QUESTIONS.filter((q) => q.speciesId === null && fresh(q));
	return general.length ? general[Math.floor(random() * general.length)] : null;
}
