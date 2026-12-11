// Example portions, using the same food IDs and per-100 g values as the meal builder.
const item=(food_id,grams)=>({food_id,grams});
export const FOOD_INSIGHTS=[
 {id:'pasta-bake',name:'Lasagna-style pasta bake',aliases:['lasagna','lasagne','pasta','bake'],description:'A beef, tomato and cheese pasta bake compared with a lighter version.',swap:'Use leaner beef and cottage cheese, with more tomato and onion.',versions:[
  {id:'pasta-bake-original',name:'Beef & cheese pasta bake',slot:'dinner',items:[item('20121',180),item('171799',130),item('170050',120),item('170001',60),item('01009',50),item('171413',10)],preparation:'Combine cooked pasta, cooked beef, tomato and onion. Top with cheese and bake until hot.'},
  {id:'pasta-bake-lighter',name:'Lean beef & cottage cheese pasta bake',slot:'dinner',items:[item('20121',180),item('174028',130),item('170050',150),item('170001',80),item('01016',80),item('01009',15),item('171413',5)],preparation:'Combine cooked pasta, lean cooked beef, tomato and onion. Top with cottage cheese and cheddar, then bake until hot.'}
 ]},
 {id:'beef-burger',name:'Beef burger',aliases:['burger','beef','sandwich'],description:'Two example beef and cheese sandwiches with different ingredients.',swap:'Try leaner beef, less cheese and more salad.',versions:[
  {id:'burger-original',name:'Beef & cheese sandwich',slot:'lunch',items:[item('172688',100),item('171799',140),item('01009',40),item('170457',60),item('171413',10)],preparation:'Assemble the cooked beef and cheese with tomato on bread.'},
  {id:'burger-lighter',name:'Lean beef & tomato sandwich',slot:'lunch',items:[item('172688',100),item('174028',140),item('01009',15),item('170457',100),item('168409',60),item('171413',5)],preparation:'Assemble the cooked lean beef, cheese, tomato and cucumber on bread.'}
 ]},
 {id:'chicken-rice',name:'Chicken & rice bowl',aliases:['chicken','rice','bowl'],description:'A chicken and rice bowl with two different portions and additions.',swap:'Use less oil and add more vegetables.',versions:[
  {id:'rice-original',name:'Chicken & rice with olive oil',slot:'lunch',items:[item('171477',150),item('20045',220),item('169967',100),item('171413',20)],preparation:'Serve cooked chicken and rice with broccoli and olive oil.'},
  {id:'rice-lighter',name:'Chicken, rice & vegetables',slot:'lunch',items:[item('171477',150),item('20045',180),item('169967',180),item('170393',100),item('171413',5)],preparation:'Serve cooked chicken and rice with broccoli, carrots and olive oil.'}
 ]}
];
export function foodInsightRecipe(id){for(const dish of FOOD_INSIGHTS){const version=dish.versions.find(v=>v.id===id);if(version)return version;}return null;}

