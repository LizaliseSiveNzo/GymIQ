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
 ]},
 {id:'chicken-pasta',name:'Chicken & tomato pasta',aliases:['chicken','pasta','tomato'],description:'A simple chicken pasta with tomato.',swap:'Use a little less oil and add more tomato.',versions:[
  {id:'chicken-pasta-original',name:'Chicken & tomato pasta',slot:'lunch',items:[item('171477',140),item('20121',180),item('170050',150),item('170001',60),item('171413',10)],preparation:'Warm the cooked chicken, pasta, tomato and onion together with the olive oil. Serve hot.'},
  {id:'chicken-pasta-lighter',name:'Chicken pasta with extra tomato',slot:'lunch',items:[item('171477',140),item('20121',160),item('170050',180),item('170001',60),item('171413',5)],preparation:'Warm the cooked chicken, pasta, tomato and onion together with the olive oil. Serve hot.'}
 ]},
 {id:'tuna-potato',name:'Tuna & potato salad',aliases:['tuna','potato','salad'],description:'Tuna and potatoes with a crisp salad.',swap:'Use yoghurt and extra vegetables instead of additional oil.',versions:[
  {id:'tuna-potato-original',name:'Tuna & potato salad',slot:'lunch',items:[item('173709',130),item('170438',250),item('170457',100),item('169247',60),item('171413',10)],preparation:'Combine drained tuna, boiled potato, tomato and lettuce. Finish with olive oil.'},
  {id:'tuna-potato-lighter',name:'Tuna & potato yoghurt salad',slot:'lunch',items:[item('173709',130),item('170438',200),item('170457',120),item('169247',80),item('170886',40)],preparation:'Combine drained tuna, boiled potato, tomato and lettuce. Spoon yoghurt over the top.'}
 ]},
 {id:'salmon-rice',name:'Salmon & rice',aliases:['salmon','fish','rice'],description:'Cooked salmon and rice with vegetables.',swap:'Use a little less oil and add more broccoli.',versions:[
  {id:'salmon-rice-original',name:'Salmon rice bowl',slot:'dinner',items:[item('171998',150),item('169704',200),item('169967',120),item('171413',10)],preparation:'Serve cooked salmon with cooked brown rice and broccoli. Drizzle with olive oil.'},
  {id:'salmon-rice-lighter',name:'Salmon rice & broccoli',slot:'dinner',items:[item('171998',140),item('169704',160),item('169967',180),item('171413',5)],preparation:'Serve cooked salmon with cooked brown rice and broccoli. Drizzle with olive oil.'}
 ]},
 {id:'turkey-potato',name:'Turkey & sweet potato',aliases:['turkey','sweet potato','potato'],description:'Roasted turkey with sweet potato and greens.',swap:'Add more greens and use less oil.',versions:[
  {id:'turkey-potato-original',name:'Turkey & sweet potato plate',slot:'dinner',items:[item('171496',160),item('168484',250),item('169141',120),item('171413',10)],preparation:'Serve roasted turkey with boiled sweet potato and green beans. Drizzle with olive oil.'},
  {id:'turkey-potato-lighter',name:'Turkey, sweet potato & greens',slot:'dinner',items:[item('171496',160),item('168484',200),item('169141',180),item('171413',5)],preparation:'Serve roasted turkey with boiled sweet potato and green beans. Drizzle with olive oil.'}
 ]},
 {id:'eggs-toast',name:'Eggs on toast',aliases:['egg','eggs','toast','bread','breakfast'],description:'Boiled eggs and wholewheat toast with tomato.',swap:'Adjust the toast portion and add extra tomato.',versions:[
  {id:'eggs-toast-original',name:'Eggs & wholewheat toast',slot:'breakfast',items:[item('173424',150),item('172688',100),item('170457',100)],preparation:'Slice the hard-boiled eggs and serve on wholewheat toast with tomato.'},
  {id:'eggs-toast-lighter',name:'Eggs, toast & tomato',slot:'breakfast',items:[item('173424',100),item('172688',70),item('170457',150)],preparation:'Slice the hard-boiled eggs and serve on wholewheat toast with tomato.'}
 ]}
];
export function foodInsightRecipe(id){for(const dish of FOOD_INSIGHTS){const version=dish.versions.find(v=>v.id===id);if(version)return version;}return null;}

