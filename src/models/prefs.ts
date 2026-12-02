import type { DateKey } from './common';

/**
 * Priority plan P2 (5.2): the per-user data that was not synced before.
 * Everything here lives under `users/{uid}/…` like the logs, keyed to the
 * Google account's uid. Vendor catalogue, menu or price data is never stored
 * (Swiggy data rules); only FitPlate's own ids and the user's own choices.
 */

export type VendorId = 'instamart' | 'zepto' | 'blinkit';

/** One document, id "settings". */
export type UserSettings = {
  units: 'metric';
  /** Vendor the checkout sheet opens on first. Blinkit stays in the model but is hidden (parked). */
  preferredVendor: VendorId | null;
  /**
   * The brand / pack the user picked per ingredient, by FitPlate ingredient key
   * (research id, or the normalised name). The value is FitPlate's own variant
   * label ("Amul · 200 g"), never a vendor SKU or price.
   */
  brandChoice: Record<string, string>;
  /** User-facing switches (e.g. "showSampleBanner"). */
  featureToggles: Record<string, boolean>;
  /** P3c: the user agreed that FitPlate may read their Swiggy Food order history for insights. */
  swiggyOrderInsights: boolean;
  /** Burners or induction plates available for cooking several dishes at once (Multi-dish cooking, 24 Oct 2026). */
  burners?: number;
  /** What is in the kitchen, by shopping-list ingredient key (24 Oct 2026). */
  pantry?: Record<string, PantryItem>;
  /** Cooked dishes put away as leftovers, with a use-by date (Day 14). */
  leftovers?: Leftover[];
  /** Automatic past-order sync (review 29 Nov, section 5): how often, and when it last ran. */
  orderSync?: { mode: 'off' | 'daily' | 'twice'; lastAt?: number };
  /** Things the person asked for that FitPlate doesn't have yet (setup free-text goal, Profile). */
  featureRequests?: { text: string; at: number; source: string }[];
  /** Details edited from the profile picture page. Optional ones may be left empty. */
  account?: { dob?: string; phone?: string; email?: string };
  /** Monthly savings goal in rupees (idea 16m); unset means no goal. */
  savingsGoalInr?: number;
  /** Limits the user's doctor gave (review 2026-11-06). When set they replace the app's number. Private. */
  doctorLimits?: DoctorLimits;
  /** Day 33: the person's workday window for reminders (hours, 24-hour clock). Defaults to 9 to 19. */
  reminderHours?: { start: number; end: number };
  /** A hot or humid day the person marked on the Water screen. Only counts on that date (hydration Topic 31). */
  /** Recent water adds (last 2 hours only), for the overhydration guard (Topic 35). */
  waterRecent?: { t: number; ml: number }[];
  /** "Not now" on the Finish your profile card: hidden until this day (YYYY-MM-DD, local). */
  profileGapsSnoozeUntil?: string;
  heatDay?: { date: string; band: 'warm' | 'hot' | 'very' };
  /** Past grocery orders read from Blinkit (28 Nov 2026), newest first, last 90 days. Items and prices only, no address or payment. */
  groceryOrders?: GroceryOrder[];
  /** Grocery order ids whose items were already added to the pantry. */
  groceryImported?: string[];
  /** Ingredients the person marked as used up or thrown away, by key, with when (freshness clock). */
  groceryUsedUp?: Record<string, number>;
};

/** One item line of a grocery order. `priceInr` is what was paid for the whole line (all packs). */
export type GroceryLine = {
  name: string;
  variant: string | null;
  priceInr: number | null;
  packs: number;
  packQty: number | null;
  packUnit: string | null;
  /** FitPlate research ingredient, when the name matched one. */
  ingredientId: string | null;
};

export type GroceryOrder = { id: string; vendor: 'blinkit' | 'instamart' | 'zepto'; placedAt: number | null; total: number | null; items: GroceryLine[] };

export type DoctorLimits = { waterMl?: number | null; sodiumMg?: number | null };

/** A cooked dish kept as leftovers. `useByDays` comes from the dish's researched storage note. */
export type Leftover = {
  /** The research dish id, or `meal:<id>` for a logged meal that isn't a FitPlate dish. */
  dishId: string;
  name: string;
  storedAt: number;
  useByDays: number;
  remix: string | null;
  /** Where the food came from; ordered food with no researched dish is kept for 1 day. */
  source?: 'cooked' | 'logged' | 'ordered';
};

/** One inventory line. Amounts are in g or ml where the unit allows, otherwise in the unit typed. */
export type PantryItem = {
  name: string;
  ingredientId: string | null;
  quantity: number | null;
  unit: string | null;
  updatedAt: number;
};

export const DEFAULT_SETTINGS: UserSettings = {
  units: 'metric',
  preferredVendor: null,
  brandChoice: {},
  featureToggles: {},
  swiggyOrderInsights: false,
};

export type ShoppingItem = {
  /** Stable key: research ingredient id, or `name:<normalised name>`. */
  key: string;
  ingredientId: string | null;
  name: string;
  /** Total across the list's dishes, null when a dish gives no amount. */
  quantity: number | null;
  unit: string | null;
  /** Amounts in a unit that can't be added to the main one (e.g. "2 small" next to "150 g"). Day 9. */
  more?: { quantity: number; unit: string | null }[];
  /** Which dishes need it. */
  dishIds: string[];
  /** The whole-ingredient checkbox: buy it or not. */
  included: boolean;
  /** Ticked off at the shop or when it arrived. */
  checked: boolean;
  /** Chosen variant label (see UserSettings.brandChoice). */
  variant: string | null;
};

export type ShoppingStatus = 'open' | 'ordered' | 'done';

/** A basket in progress, so it can be started on the laptop and finished on the phone. */
export type ShoppingList = {
  title: string;
  dishIds: string[];
  /** Servings per dish id. */
  servings: Record<string, number>;
  items: ShoppingItem[];
  status: ShoppingStatus;
  /** Where it was bought: a vendor, or "self" for the plain "Continue". */
  boughtVia: VendorId | 'self' | null;
  orderedAt: number | null;
};

/** Append-only weight entry. */
export type WeightLog = {
  timestamp: number;
  dateKey: DateKey;
  kg: number;
  demoSample?: boolean;
};

/** The user's own rating of a dish (id = dishId). Feeds the post-launch FitPlate Score. */
export type DishRating = {
  dishId: string;
  stars: 1 | 2 | 3 | 4 | 5;
  note: string | null;
};

/** Append-only: one finished cook. */
export type CookCompletion = {
  timestamp: number;
  dateKey: DateKey;
  dishId: string;
  servings: number;
  /** FitPlate's estimate of what it cost to make, when known. */
  costInr: number | null;
  /** What ordering would have cost (research estimate or the live bill the user saw), when known. */
  orderPriceInr: number | null;
  /** How the ingredients were bought. */
  boughtVia: VendorId | 'self' | null;
  demoSample?: boolean;
};
