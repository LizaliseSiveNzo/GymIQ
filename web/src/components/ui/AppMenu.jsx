import {useId} from 'react';
import {Link} from 'react-router-dom';
import useDismissibleMenu from '../../hooks/useDismissibleMenu.js';
import '../../pages/mf/workoutWeek.css';

export default function AppMenu({label='GymIQ menu', shortcuts='GymIQ shortcuts', variant='training', children}){
 const {details,close,onBlur}=useDismissibleMenu(),menuId=useId();
 return <details ref={details} className={variant+'-tools'} onBlur={onBlur}>
  <summary aria-label={label} aria-controls={menuId}><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 8h16M4 16h16" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg><span>Menu</span></summary>
  <nav id={menuId} className={variant+'-tools-panel'} aria-label={shortcuts}>
   <Link to="/more" onClick={close} className="menu-account"><span>Account</span><span aria-hidden="true">↗</span></Link>
   {children ? children(close) : <Link to="/tour" onClick={close}><span>How GymIQ works</span><span aria-hidden="true">↗</span></Link>}
  </nav>
 </details>;
}
