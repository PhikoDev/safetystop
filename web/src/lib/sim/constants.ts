/**
 * Typed view of spec/constants.json, the rules shared with the C# server.
 * Import from here, never hard-code a rule value in game code.
 */
import constants from '../../../../spec/constants.json';

export const RULES = constants;
export type Rules = typeof constants;

/** Game-ms advanced per real second. */
export const GAME_MS_PER_REAL_MS = RULES.time.gameSecondsPerRealSecond;
export const SAMPLE_MS = RULES.time.sampleIntervalGameMs;
