-- Correct visible labels for the basic-food catalogue.
update public.nutrition_foods set data=jsonb_set(data,'{name}','"Potato ? boiled"'::jsonb) where id='170438';
update public.nutrition_foods set data=jsonb_set(data,'{name}','"Potato ? raw"'::jsonb) where id='170026';
update public.nutrition_foods set data=jsonb_set(data,'{name}','"Potato ? microwaved"'::jsonb) where id='170441';
update public.nutrition_foods set data=jsonb_set(data,'{name}','"Carrot ? cooked"'::jsonb) where id='170394';
