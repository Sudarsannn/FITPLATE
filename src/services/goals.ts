import type { ExtraGoal, MainGoal } from '../models/survey';

/**
 * Several main goals at once (review 29 Nov, 2.2). The goal that sets the calorie direction is picked by priority;
 * the combination changes the numbers, not just the label: losing weight while building muscle is a smaller deficit
 * with the muscle protein level, gaining and building muscle is a surplus with muscle protein.
 */
export const GOAL_PRIORITY: MainGoal[] = ['lose', 'gain', 'muscle', 'maintain'];

export function primaryGoal(goals: readonly MainGoal[], fallback: MainGoal): MainGoal {
  return GOAL_PRIORITY.find((g) => goals.includes(g)) ?? fallback;
}

export function kcalShift(goals: readonly MainGoal[], shifts: Record<MainGoal, number>, fallback: MainGoal): number {
  if (goals.length === 0) return shifts[fallback];
  const lose = goals.includes('lose');
  const gain = goals.includes('gain');
  const muscle = goals.includes('muscle');
  if (lose && gain) return shifts.maintain; // they cancel: eat at maintenance
  if (lose && muscle) return Math.round((shifts.lose + shifts.muscle) / 2 / 10) * 10; // gentle deficit, protein high
  if (lose) return shifts.lose;
  if (gain) return shifts.gain;
  if (muscle) return shifts.muscle;
  return shifts.maintain;
}

export function proteinPerKg(goals: readonly MainGoal[], per: Record<MainGoal, number>, fallback: MainGoal): number {
  if (goals.length === 0) return per[fallback];
  return Math.max(...goals.map((g) => per[g]));
}

/** What a typed goal maps to in the app today, or null when it is something new we should ask the team to add. */
const KEYWORDS: { re: RegExp; goal: ExtraGoal; reply: string }[] = [
  { re: /sleep|insomnia/i, goal: 'better-sleep', reply: 'We will keep dinner suggestions lighter and early, and remind you to wind down.' },
  { re: /wake|morning|early/i, goal: 'wake-early', reply: 'We will plan an easy breakfast the night before.' },
  { re: /water|hydrat/i, goal: 'drink-water', reply: 'Your water target and reminders are on.' },
  { re: /protein/i, goal: 'more-protein', reply: 'Suggestions will lean to higher protein dishes.' },
  { re: /sugar|sweet/i, goal: 'less-sugar', reply: 'We will favour dishes with less added sugar.' },
  { re: /salt|sodium|bp|pressure/i, goal: 'less-salt', reply: 'We will watch salt and flag salty dishes.' },
  { re: /heart|cholesterol/i, goal: 'heart-health', reply: 'We will favour heart-friendly dishes and watch salt and fat.' },
  { re: /gut|digest|bloat/i, goal: 'gut-health', reply: 'We will favour fibre-rich and gentle dishes.' },
  { re: /junk|packaged|processed/i, goal: 'less-junk', reply: 'We will suggest home-cooked swaps for packaged food.' },
  { re: /prep|batch/i, goal: 'meal-prep', reply: 'Your weekly planner will favour batch-cook dishes.' },
  { re: /stress|calm|anxi/i, goal: 'reduce-stress', reply: 'We will add short breaks and calming routines to your plan.' },
  { re: /cheap|budget|save money|spend/i, goal: 'eat-cheaper', reply: 'We will rank cheaper dishes first.' },
];

export function answerCustomGoal(text: string): { goal: ExtraGoal | null; reply: string } {
  const t = text.trim();
  if (!t) return { goal: null, reply: '' };
  const hit = KEYWORDS.find((k) => k.re.test(t));
  if (hit) return { goal: hit.goal, reply: `Added "${t}" as ${hit.goal.replace(/-/g, ' ')}. ${hit.reply}` };
  return { goal: null, reply: `Thanks. "${t}" is not something FitPlate does yet, so we have sent it to the team as a request for the next update.` };
}
