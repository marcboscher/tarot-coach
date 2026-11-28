import { GENERAL_HEURISTICS } from './general';
import { registerHeuristics } from './index';
import { TAKER_HEURISTICS } from './taker';

// Importing this module fills the HEURISTICS registry (Task 14 adds DEFENSE_HEURISTICS here).
registerHeuristics(TAKER_HEURISTICS);
registerHeuristics(GENERAL_HEURISTICS);

export { GENERAL_HEURISTICS, TAKER_HEURISTICS };
