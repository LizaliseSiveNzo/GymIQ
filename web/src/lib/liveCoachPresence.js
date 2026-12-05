// A Live view may be opened from the launcher or the coach page. Track each
// mounted view independently so closing one cannot clear another's guard.
const openViews=new Set();
export function registerLiveCoachView(){
 const token={};openViews.add(token);let registered=true;
 return ()=>{if(registered){registered=false;openViews.delete(token);}};
}
export function isLiveCoachOpen(){return openViews.size>0;}
