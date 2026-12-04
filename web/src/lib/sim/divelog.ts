/**
 * The dive log submitted to the API (spec/RULES.md § Dive-log validation). The server
 * replays `samplesCm` and `photos` itself; `claimed` is what this client computed, and
 * any disagreement gets the dive rejected.
 */
import { RULES } from './constants';
import type { DiveState, EndReason } from './dive';
import type { PhotoEvent, ScoreBreakdown } from './scoring';
import type { QuizAnswer } from './quiz';

export interface DiveLog {
	rulesVersion: number;
	seed: number;
	handle: string;
	samplesCm: number[];
	photos: PhotoEvent[];
	/** Safety-stop quiz answers, in the order given. */
	quiz: QuizAnswer[];
	claimed: {
		score: number;
		ascentViolations: number;
		airBar: number;
		endReason: EndReason | null;
	};
	/** The daily challenge (YYYY-MM-DD) this dive is entered in, if any. */
	challenge?: string;
}

export interface DiveRecord {
	seed: number;
	challenge?: string | null;
	samplesCm: readonly number[];
	photos: readonly PhotoEvent[];
	quiz?: readonly QuizAnswer[];
	dive: DiveState;
	score: ScoreBreakdown;
}

export function buildDiveLog(record: DiveRecord, handle: string): DiveLog {
	return {
		rulesVersion: RULES.version,
		seed: record.seed,
		handle,
		samplesCm: [...record.samplesCm],
		photos: [...record.photos],
		quiz: [...(record.quiz ?? [])],
		claimed: {
			score: record.score.total,
			ascentViolations: record.dive.ascentViolations,
			airBar: record.dive.airBar,
			endReason: record.dive.endReason
		},
		...(record.challenge ? { challenge: record.challenge } : {})
	};
}

/** Stable server error codes → what the player sees. */
export const REJECTION_MESSAGES: Record<string, string> = {
	rulesVersionMismatch: 'This game version is out of date. Reload the page and dive again.',
	invalidHandle: "That diver name isn't allowed.",
	tooFewSamples: 'The dive was too short to log.',
	tooManySamples: 'The dive log is longer than a full cylinder allows.',
	badStartDepth: "The dive didn't start at the entry point.",
	depthOutOfRange: 'The depth profile goes deeper than the reef.',
	impossibleDepthChange: 'The depth profile changes faster than a diver can swim.',
	samplesAfterEnd: 'The log continues after the dive ended.',
	diveNotEnded: "The dive hasn't ended yet.",
	photoFieldOutOfRange: 'A photo has impossible distance or framing values.',
	photoOutsideDive: 'A photo was taken outside the dive.',
	strobeNotRecycled: 'Photos were taken faster than the strobe recycles.',
	tooManyPhotos: 'The log has more photos than the camera holds.',
	unknownInstance: "A photographed creature doesn't live on this reef.",
	speciesMismatch: 'A photographed creature was misidentified.',
	creatureNotPresent: "A photographed creature wasn't there at that moment.",
	ascentViolationsMismatch: "The fast ascents in the profile don't match the score.",
	airMismatch: "The air used doesn't match the depth profile.",
	endReasonMismatch: "The way the dive ended doesn't match the profile.",
	tooManyAnswers: 'The log has more quiz answers than the quiz asks.',
	invalidAnswer: "A quiz answer doesn't match any question.",
	repeatedQuestion: 'A quiz question was answered twice.',
	answerOutsideStop: 'A quiz answer was given outside the safety stop.',
	questionNotEarned: "A quiz question was about an animal you didn't photograph.",
	scoreMismatch: "The score doesn't match the photos and the profile.",
	invalidChallenge: "That daily challenge has closed. Today's reef is a new one."
};
