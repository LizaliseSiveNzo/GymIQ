-- Correct visible basic-food labels.
update public.nutrition_foods set data=jsonb_set(data,'{name}','"Potato \u00b7 boiled"'::jsonb) where id='170438';
update public.nutrition_foods set data=jsonb_set(data,'{name}','"Potato \u00b7 raw"'::jsonb) where id='170026';
update public.nutrition_foods set data=jsonb_set(data,'{name}','"Potato \u00b7 microwaved"'::jsonb) where id='170441';
update public.nutrition_foods set data=jsonb_set(data,'{name}','"Carrot \u00b7 cooked"'::jsonb) where id='170394';
