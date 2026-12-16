import {Link} from 'react-router-dom';
import {useEffect,useRef,useState} from 'react';
import './addFoodSheet.css';

const options=[
 {key:'search',title:'Search food',detail:'Find food or build a meal',icon:<><circle cx="10.8" cy="10.8" r="6.4"/><path d="m16 16 4 4"/></>},
 {key:'recent',title:'Recent & saved',detail:'Log something you eat often',icon:<><path d="M3.5 11a8.5 8.5 0 1 1 2.1 6.3"/><path d="M3.5 5.8V11h5.2M12 7.5v4.8l3 1.8"/></>},
 {key:'camera',title:'Camera',detail:'Scan a meal or product',icon:<><path d="M4 7.5h3.3L9 5.3h6l1.7 2.2H20v11.3H4z"/><circle cx="12" cy="13.1" r="3.1"/></>},
 {key:'voice',title:'Voice',detail:'Say what you ate',icon:<><rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M6.5 11a5.5 5.5 0 0 0 11 0M12 16.5v3.8M9 20.3h6"/></>},
];
export const ADD_FOOD_CAMERA_CHOICES=[
 {key:'camera',title:'Take photo',detail:'Use your camera'},
 {key:'gallery',title:'Choose photos',detail:'Select from your device'},
];

export default function AddFoodSheet({premium=false,onClose,onSearch,onRecent,onCamera,onGallery,onVoice,recentContent,day,feedback}) {
 const dialog=useRef(null);
 const [view,setView]=useState('main');
 const handlers={search:onSearch,recent:()=>{if(recentContent)setView('recent');else onRecent?.();},camera:()=>setView('camera'),voice:onVoice};
 const cameraHandlers={camera:onCamera,gallery:onGallery};
 useEffect(()=>{if(dialog.current&&!dialog.current.open)dialog.current.showModal();},[]);
 return <dialog ref={dialog} className="add-food-sheet" aria-labelledby="add-food-title" onCancel={event=>{event.preventDefault();onClose();}}>
  <div className="add-food-sheet-heading"><div>{view!=='main'&&<button type="button" className="add-food-sheet-back" onClick={()=>setView('main')}>‹ Back</button>}<h2 id="add-food-title">{view==='recent'?'Recent & saved':view==='camera'?'Add a photo':'Add food'}</h2>{view==='main'&&day&&<p className="add-food-sheet-date">Logging for {day}</p>}</div><button type="button" className="add-food-sheet-close" aria-label="Close" onClick={onClose}>×</button></div>
  {feedback&&<p className={feedback.error?'inline-error':'nutrition-notice'} role={feedback.error?'alert':'status'}>{feedback.text}</p>}
  {view==='recent'?<div className="add-food-sheet-recent">{recentContent}</div>:view==='camera'&&!premium?<div className="add-food-sheet-options"><p>Premium estimates portions and reads food labels from photos. You can search foods and scan barcodes for free.</p><Link className="btn btn-primary" to="/more?upgrade=1#membership">See Premium</Link><button className="btn btn-secondary" onClick={onSearch}>Search food</button></div>:view==='camera'?<div className="add-food-sheet-options">{ADD_FOOD_CAMERA_CHOICES.map(option=><button type="button" key={option.key} className="add-food-sheet-option" onClick={cameraHandlers[option.key]}><span className="add-food-sheet-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{option.key==='camera'?<><path d="M4 7.5h3.3L9 5.3h6l1.7 2.2H20v11.3H4z"/><circle cx="12" cy="13.1" r="3.1"/></>:<><rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="8.5" cy="9" r="1.5"/><path d="m4 17 4.5-4 3 2.5 3.5-4 5 5"/></>}</svg></span><span className="add-food-sheet-option-text"><strong>{option.title}</strong><small>{option.key==='camera'&&!premium?'Photo scans · Premium':option.detail}</small></span><span className="add-food-sheet-arrow" aria-hidden="true">›</span></button>)}</div>:<div className="add-food-sheet-options">{options.map(option=><button type="button" key={option.key} className="add-food-sheet-option" onClick={handlers[option.key]}>
   <span className="add-food-sheet-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{option.icon}</svg></span>
   <span className="add-food-sheet-option-text"><strong>{option.title}</strong><small>{option.key==='camera'&&!premium?'Photo scans · Premium':option.detail}</small></span><span className="add-food-sheet-arrow" aria-hidden="true">›</span>
  </button>)}</div>}
 </dialog>;
}
