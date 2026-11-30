# FitPlate Build Day 41 (maintenance) 2026-11-30

## 1. HEADER
- Maintenance run, data sync only. Supervisor review read: FitPlate_Review_2026-11-18.md (newest; nothing new to carry over).
- Checks: tsc clean, lint 0 errors, 1121 jest tests pass, web export builds, headless Chromium smoke test of the login page shows no errors.

## 2. SUMMARY
Data synced from research: new condition profile Pregnancy, 3 new exercises plus one resistance-band row (ab wheel rollout, bhramari, kettlebell swing, band row and pull-apart), new nutrient riboflavin-b2, niacin updated, 20 dishes re-priced (ingredient price estimates rounded differently, for example upma 110 to 120). Pregnancy was already wired into Move safety (moveSafety.ts); it is not yet wired into water or sodium limits.
Known research issue: choline fails validation (an altUnits factor of 0), so it stays out of the app until the research is fixed.

## 3 to 12
No feature built this run. Carry-over: electrolytes (Topic 32), food water (33), urine colour (34), workday timing, and the condition profiles (including pregnancy and heart disease) into water and sodium limits.
