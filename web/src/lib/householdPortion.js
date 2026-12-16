// Approximate weights for review only. Match the entire expression so a
// second ingredient, explicit weight or preparation is never silently lost.
const counts={a:1,an:1,one:1,two:2,three:3,four:4,five:5,six:6};
const items=[
  [/^(?:hard )?boiled eggs?$/,'173424',50],
  [/^(?:whole )?raw eggs?$/,'01123',50],
  [/^slices? of brown bread$/,'za-3211',30],
  [/^slices? of whole ?wheat bread$/,'172688',40],
  [/^portions? of (?:stiff pap|pap)$/,'za-3400',100],
  [/^portions? of (?:soft|slap) pap$/,'za-3399',200],
  [/^portions? of cooked oats$/,'za-3239',110]
];
export function householdPortion(input){
 const text=String(input).trim().toLowerCase().replace(/-/g,' ').replace(/\s+/g,' ');
 if(/^(?:half (?:an? )?|1\/2 )(?:avo|avocado)$/.test(text))return {id:'171705',grams:80};
 const match=/^(a|an|one|two|three|four|five|six|[1-6]) (.+)$/.exec(text);
 if(!match)return null;
 const item=items.find(([pattern])=>pattern.test(match[2]));
 return item?{id:item[1],grams:(counts[match[1]]||Number(match[1]))*item[2]}:null;
}

// Allow "150g rice" and "rice 150 grams" in the picker. Always ask the
// user to choose the preparation before placing an amount into the editor.
export function pickerQuery(input){
 const text=input.trim();
 const match=/^(\d+(?:\.\d{1,2})?)\s*(?:grams?|g)\s+(?:of\s+)?(.+)$/i.exec(text);
 const tail=/^(.+?)\s+(\d+(?:\.\d{1,2})?)\s*(?:grams?|g)$/i.exec(text);
 const grams=Number(match?.[1]??tail?.[2]);
 if(grams>=1&&grams<=1500)return {name:match?.[2]??tail[1],grams};
 if(/^(?:[1-6]|an?|one|two|three|four|five|six) eggs?$/i.test(text))
   return {name:'egg',clarify:'Choose the preparation and check the total grams.'};
 return {name:text};
}
