import { getIngredient } from '../data/research';
import type { Ingredient } from '../models/research';
import { type MyPrice, withMyPrice } from './groceries';

/**
 * "Your real prices" (Blinkit, 28 Nov 2026): the newest price the person paid
 * per ingredient. The store sets it whenever saved grocery orders change; the
 * cost-to-make lookups read it, so dish costs use your own prices first.
 */
let current: Readonly<Record<string, MyPrice>> = {};

export function setMyPrices(next: Readonly<Record<string, MyPrice>>): void {
  current = next;
}

export const getMyPrices = (): Readonly<Record<string, MyPrice>> => current;

/** getIngredient, with your own paid price as the current estimate when there is one. */
export const pricedIngredient = (id: string): Ingredient | undefined => withMyPrice(getIngredient(id), current);
