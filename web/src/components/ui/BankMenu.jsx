import AppMenu from './AppMenu.jsx';
import {Link} from 'react-router-dom';
import {BANK_SECTIONS} from '../../lib/bankSection.js';
import {useTimerAccess} from '../../shell/timerAccess.js';
import './bankMenu.css';

const groups=[{label:'Food & logging',keys:['home','plan','builder','diary']},{label:'Goals & progress',keys:['goals','weight','insights']},{label:'About the numbers',keys:['sources']}];
export default function BankMenu({section}){
 const {openTimer,timerRunning}=useTimerAccess();
 return <AppMenu label="Calorie Bank menu" shortcuts="Calorie Bank sections" variant="bank">{close=><>
   {groups.map(group=><div key={group.label}><span className="bank-tools-group">{group.label}</span>{group.keys.map(key=><Link key={key} to={`/bank?section=${key}`} aria-current={section===key?'page':undefined} onClick={close}><span>{key==='goals'?'Edit goals':key==='plan'?'Meal calendar':BANK_SECTIONS[key]}</span><span aria-hidden="true">{section===key?'✓':'↗'}</span></Link>)}</div>)}<div><span className="bank-tools-group">Tools</span><Link to="/coach?checkin=1" onClick={close}><span>Weekly check-in</span><span aria-hidden="true">↗</span></Link><button type="button" onClick={()=>{close();openTimer();}}><span>Timer{timerRunning?' · running':''}</span><span aria-hidden="true">◷</span></button></div>
 </>}</AppMenu>;
}
