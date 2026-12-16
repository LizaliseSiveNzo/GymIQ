# Food logging and search

The ingredient picker, quick logging, Live Coach and Chat Coach share the matching functions in `supabase/functions/_shared/nutrition/search.js`. They run locally against the catalogue wherever possible. The two coaches receive shortlists for specific queries. Saved plans remain subject to diet and pantry checks. Logging an already eaten item does not make it eligible for a meal plan.

## Catalogue maintenance

- Keep `foods.json` and `public.nutrition_foods` in sync by stable ID. A new item needs a migration and a matching test fixture. Avoid reusing IDs or silently changing historical nutrient values.
- Use kcal and grams of protein, fat and carbohydrates per 100 g. Check preparation, portion and source before adding aliases. Never treat a dry and cooked portion as interchangeable.
- The December diary expansion uses the South African Department of Health [food tables](https://www.health.gov.za/wp-content/uploads/2026/01/National-Renal-Nutrition-Practice-Guidelines-for-Adults-June-2018.pdf). For codes 3400, 3399, 3401, 3280, 2931, 3239, 3211 and 3176, scale each listed portion to 100 g and divide energy in kilojoules by 4.184 to convert to kcal. The approximate half avocado weight uses two quarters of 40 g from code 3656.
- Products are estimates from the existing `saFoods.json`. Reuse an existing entry for equal names ignoring case. Gram products receive a stable sap- ID. The separate product editor handles drinks in millilitres. Two unflavoured waters with zero calories remain outside calorie logging.
- The new items are marked diary_only. Empty allergen arrays on these records do not indicate suitability. Do not recommend them or interpret missing dietary metadata as verification.
- Run the full web suite before publishing. The diary search tests check all names and aliases against the Live Coach shortlist and confirm that the new rows match the SQL. Release the database additions before deploying the coach functions and app.
