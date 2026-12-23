import AppMenu from './AppMenu.jsx';
import {Link} from 'react-router-dom';
import {useTimerAccess} from '../../shell/timerAccess.js';

export default function TrainingMenu(){
 const {openTimer,timerRunning}=useTimerAccess();
 return <AppMenu label="Training menu" shortcuts="Training shortcuts">{close=><>
   <span className="training-tools-group">Start & explore</span>
   <Link to="/workout/wearables" onClick={close}><span>Wearables preview</span><span aria-hidden="true">↗</span></Link>
   <Link to="/workout/readiness" onClick={close}><span>Daily check-in</span><span aria-hidden="true">↗</span></Link>
   <Link to="/workout/session/free" onClick={close}><span>Freestyle workout</span><span aria-hidden="true">＋</span></Link>
   <Link to="/exercises" onClick={close}><span>Exercise library</span><span aria-hidden="true">↗</span></Link>
   <button type="button" onClick={()=>{close();openTimer();}}><span>Timer{timerRunning?' · running':''}</span><span aria-hidden="true">◷</span></button>
   <span className="training-tools-group training-tools-divider">Your progress</span>
   <Link to="/workout/partners" onClick={close}><span>Training partners</span><span aria-hidden="true">↗</span></Link>
   <Link to="/workout/reviews" onClick={close}><span>Monthly &amp; annual reviews</span><span aria-hidden="true">↗</span></Link>
   <Link to="/workout/report" onClick={close}><span>Weekly progress</span><span aria-hidden="true">↗</span></Link>
   <Link to="/workout/achievements" onClick={close}><span>Achievement cards</span><span aria-hidden="true">↗</span></Link>
   <Link to="/workout/patterns" onClick={close}><span>Training patterns</span><span aria-hidden="true">↗</span></Link>
   <Link to="/workout/analytics" onClick={close}><span>Analytics</span><span aria-hidden="true">↗</span></Link>
   <Link to="/workout/stats" onClick={close}><span>Exercise stats</span><span aria-hidden="true">↗</span></Link>
   <Link to="/workout/history" onClick={close}><span>History</span><span aria-hidden="true">↗</span></Link>
   <Link to="/coach/adaptive" onClick={close}><span>Adaptive Coach</span><span aria-hidden="true">↗</span></Link>
   <Link to="/coach?checkin=1" onClick={close}><span>Weekly check-in</span><span aria-hidden="true">↗</span></Link>
 </>}</AppMenu>;
}
