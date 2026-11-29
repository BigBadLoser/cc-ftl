import type { NestStage, WreckSpec } from '../nests/defs';
import type { Contact } from './types';

/**
 * A wreck the rogue AI claimed (#630; galaxy/nests.ts, sim/nests/). Id: `<node>#<structure index>` for a generated derelict, `<node>#w<seed>` for a
 * battle wreck. While the node is the player's, the wreck itself is the truth (`RogueNestC`); leaving writes stage, stock and parts back here.
 */
export interface NestState {
  node: string;
  /** The generated derelict structure it is (absent for a battle wreck). */
  structure?: number;
  wreck: WreckSpec;
  stage: NestStage;
  /** Turn of the last stage change. */
  since: number;
  /** Scrap units gathered (stripping), and template parts standing (building). */
  stock: number;
  built: number;
  /** The rogue ship whose AI core runs the party, until the nest's own core stands. */
  scout?: Contact;
  /** Why a shut nest was shut. */
  shut?: 'hunted' | 'hacked' | 'cleared';
}
