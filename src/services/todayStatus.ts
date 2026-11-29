/**
 * Today's short status card (review 29 Nov, section 6): at most five plain points about everything in the app,
 * most urgent first. Pure, so Jest can test it.
 */
export type StatusPoint = { id: string; icon: string; text: string; route: string };

export type StatusInput = {
  hour: number;
  waterGlasses: number;
  waterTarget: number;
  /** No pushed water target (doctor-led): water is never mentioned. */
  waterQuiet: boolean;
  mealsLogged: number;
  kcalIn: number;
  kcalTarget: number;
  proteinG: number;
  proteinTarget: number;
  leftoversDue: string[];
  lowStock: string[];
  workoutMinToday: number;
  syncStale: boolean;
};

export function statusPoints(i: StatusInput, max = 5): StatusPoint[] {
  const out: StatusPoint[] = [];
  if (i.leftoversDue.length) out.push({ id: 'leftovers', icon: 'snow-outline', text: `Use up ${i.leftoversDue.slice(0, 2).join(' and ')} today`, route: '/(tabs)' });
  if (!i.waterQuiet && i.hour >= 11 && i.waterTarget > 0 && i.waterGlasses < Math.floor(i.waterTarget * Math.min(1, (i.hour - 7) / 12)) ) out.push({ id: 'water', icon: 'water-outline', text: `You are running low on water: ${i.waterGlasses} of ${i.waterTarget} glasses`, route: '/water' });
  if (i.mealsLogged === 0 && i.hour >= 10) out.push({ id: 'log', icon: 'restaurant-outline', text: 'No meal logged yet today', route: '/log' });
  if (i.hour >= 15 && i.proteinTarget > 0 && i.proteinG < i.proteinTarget * 0.5) out.push({ id: 'protein', icon: 'barbell-outline', text: `Protein is low: ${Math.round(i.proteinG)} of ${i.proteinTarget} g`, route: '/suggest' });
  if (i.lowStock.length) out.push({ id: 'stock', icon: 'basket-outline', text: `Time to refill ${i.lowStock.slice(0, 2).join(' and ')}`, route: '/basket' });
  if (i.workoutMinToday === 0 && i.hour >= 16) out.push({ id: 'move', icon: 'walk-outline', text: 'No movement yet today. Even 10 minutes counts', route: '/move' });
  if (i.syncStale) out.push({ id: 'sync', icon: 'sync-outline', text: 'Your past orders have not synced in a while', route: '/connections' });
  return out.slice(0, max);
}
