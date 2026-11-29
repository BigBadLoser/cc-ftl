import { defineComponent } from '../ecs';
import type { NestStage, WreckSpec } from './defs';

/**
 * On a wreck the rogue AI has claimed, while its node is the player's (#630). The galaxy's record (`GalaxyState.nests[id]`) is written from it
 * when the player leaves (galaxy/nestBind.ts); while it is here the wreck is the truth: its scrap is the stock (`nestStock`), its standing
 * template parts are what is built (`partsStanding`).
 */
export interface RogueNest {
  /** The nest id (galaxy/nestIndex.ts). */
  id: string;
  /** The hull it is (the template plan is made from it, `nestPlan`). */
  wreck: WreckSpec;
  stage: NestStage;
  /** The scout ship whose AI core runs the party until the nest's own stands (0: none, or gone). */
  scout: number;
  /** The robots the scout brought: crossing to the wreck, or at work on it. */
  party: number[];
  /** Why it was shut, once it is. */
  shut?: 'hunted' | 'hacked' | 'cleared';
}
export const RogueNestC = defineComponent<RogueNest>('rogueNest');
