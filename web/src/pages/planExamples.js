export const icons={
arrow:'M4 12h16m-7-7 7 7-7 7',up:'M5 19 19 5M6 5h13v13',check:'m5 12 4 4L19 6',timer:'M9 2h6m-3 0v3m6 2 2-2m-8 4v5l3 2M21 14a9 9 0 1 1-18 0 9 9 0 0 1 18 0',close:'M6 6l12 12M6 18 18 6',
dumb:'m6 5-2 2 4 4 2-2zm12 8-2 2 4 4 2-2zM9 10l7 7M3 9l4-4M2 7l3-3m12 16 4-4m-2 6 3-3',
gym:'M2 10v4m3-8v12m3-10v8m0-4h8m0-4v8m3-10v12m3-8v4',food:'M4 13h16M2 13h20M3 13q1 7 9 7t9-7M6 13Q5 7 2 6q6-1 9 5M12 13q0-9 10-10-2 10-10 10M13 12l5-5',
chat:'M20 15a4 4 0 0 1-4 4H9l-5 3V7a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4zM8 9h8m-8 4h5',voice:'M3 10v4m4-8v12m5-15v18m5-14v10m4-8v6',camera:'M3 6h12v12H3zM15 10l6-3v10l-6-3',shield:'m12 2 8 3v6q0 7-8 11-8-4-8-11V5zM8 12l3 3 5-6',leaf:'M3 21 16 8m-10 9C-1 7 12 5 21 3c-1 10-3 20-15 14Z',spark:'M10 3c0 6-3 9-8 10 5 1 8 4 8 9 1-5 3-8 9-9-6-1-8-4-9-10ZM19 2v6m-3-3h6',refresh:'M4 10a8 8 0 1 1 1 7M4 4v6h6',calendar:'M4 5h16v16H4zm0 5h16M8 3v4m8-4v4'};

export const cardsFree=[
  ['training-week','Plan your week','Schedule your workouts and carry your routine into next week.'],
  ['exercise-records','See your best sets','Compare your last session with your personal best.'],
  ['calorie-bank','Log your meals','Check your calorie and macro estimates throughout the day.'],
  ['working-sets','Track every set','Keep weights, reps and rest time together.']];
export const cardsPaid=[
  ['live-coach','Talk during training','Ask for a swap or turn on the camera to count supported movements.'],
  ['chat-coach','Ask about your routine','Get answers based on your saved workout history.'],
  ['snap-a-meal','Snap a meal','Check the estimated portion and calories before you log it.'],
  ['calorie-bank','Plan your meals','Get AI meal ideas and adjust the plan to suit your day.']];
export const questions=paid=>paid?[
['How does Live Coach time work?','You have 20 minutes per calendar month, counted in started minutes. The camera starts off. Camera and voice features depend on device support and permissions.'],
['What happens after 30 days?','Your paid access ends unless you renew manually through Yoco. Your Free account stays available. There is no automatic debit.'],
['Can the coach edit my workouts?','You review and confirm a proposed change before it is saved. Camera tracking is optional and available for supported movements.']
]:[
['Is GymIQ really free?','Yes. Plan workouts, track sets, use rest timers and log food without a payment card. Live Coach, AI chat and meal photo estimates are optional Premium features.'],
['Do I need to download anything?','Use GymIQ in your phone browser. You can also add it to your home screen.'],
['Can I log food without speaking?','Yes. Search for food or type a quick command, check the portion and confirm. Food values are estimates.']
];
