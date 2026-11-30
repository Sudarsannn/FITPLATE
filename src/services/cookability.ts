import { getIngredient } from '../data/research';
import type { Dish } from '../models/research';
import { ingredientKey } from './vendors/basket';

/** Things a dish still works without: garnish, finishing touches, optional spice and sweetness. */
const SKIPPABLE = /garnish|optional|to taste|coriander|cilantro|curry leaves|mint|lemon|lime|cream|kasuri|chaat masala|cashew|raisin|saffron|cardamom|clove|bay leaf|cinnamon|garam masala|asafoetida|hing|sugar|jaggery|ghee|butter|nuts|almond|pista|sesame|poppy/i;
const LEAVE_OUT = /leave it out|omit|skip|not needed|optional/i;

export type Assessment = {
  /** The dish can still be made with what is not missing. */
  canCook: boolean;
  /** Missing and not replaceable: the dish cannot be made without them. */
  blockers: string[];
  /** Missing, but there is a replacement: use this instead. */
  swaps: { name: string; use: string }[];
  /** Missing and the dish works without it, with a cost to taste or finish. */
  skips: { name: string; loses: string }[];
};

/** What the dish loses when an ingredient is left out, in plain words. */
function lossFor(name: string): string {
  if (/coriander|cilantro|mint|curry leaves|lemon|lime/i.test(name)) return 'Less fresh taste and colour on top.';
  if (/cream|butter|ghee/i.test(name)) return 'Less richness.';
  if (/sugar|jaggery/i.test(name)) return 'A little less balance in the sweetness.';
  if (/cashew|raisin|nuts|almond|pista|sesame|poppy/i.test(name)) return 'Less crunch and creaminess.';
  return 'A little less depth of flavour and aroma.';
}

/**
 * Can the dish still be made when these ingredients (by shopping key) are missing? An ingredient is a blocker when it
 * is not on the "works without" list and the research knows no replacement for it; otherwise it is a swap or a skip.
 */
export function assessMissing(dish: Pick<Dish, 'ingredients'>, missingKeys: ReadonlySet<string>): Assessment {
  const out: Assessment = { canCook: true, blockers: [], swaps: [], skips: [] };
  const seen = new Set<string>();
  for (const line of dish.ingredients) {
    if (!line.name) continue;
    const key = ingredientKey(line.ingredientId, line.name);
    if (!missingKeys.has(key) || seen.has(key)) continue;
    seen.add(key);
    const subs = (line.ingredientId ? getIngredient(line.ingredientId)?.substitutes : null) ?? [];
    const leaveOut = subs.some((s) => LEAVE_OUT.test(s));
    const swap = subs.find((s) => !LEAVE_OUT.test(s));
    if (SKIPPABLE.test(line.name) || leaveOut) out.skips.push({ name: line.name, loses: lossFor(line.name) });
    else if (swap) out.swaps.push({ name: line.name, use: swap });
    else out.blockers.push(line.name);
  }
  out.canCook = out.blockers.length === 0;
  return out;
}
