import { DEFENSE_HEURISTICS } from './defense';
import { GENERAL_HEURISTICS } from './general';
import { registerHeuristics } from './index';
import { TAKER_HEURISTICS } from './taker';

// Importing this module fills the HEURISTICS registry.
registerHeuristics(TAKER_HEURISTICS);
registerHeuristics(GENERAL_HEURISTICS);
registerHeuristics(DEFENSE_HEURISTICS);

export { DEFENSE_HEURISTICS, GENERAL_HEURISTICS, TAKER_HEURISTICS };
