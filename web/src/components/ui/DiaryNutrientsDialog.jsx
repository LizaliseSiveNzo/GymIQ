import {useEffect,useRef} from 'react';
import './diaryNutrientsDialog.css';

const nutrients=[['Protein','protein'],['Carbs','carbs'],['Fat','fat'],['Sugar','sugar']];
const format=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0
 ? `${new Intl.NumberFormat(undefined,{maximumFractionDigits:1}).format(value)} g`
 : 'Not available';

export default function DiaryNutrientsDialog({data,onClose}) {
 const dialog=useRef(null);
 useEffect(()=>{if(dialog.current&&!dialog.current.open)dialog.current.showModal();},[]);
 return <dialog ref={dialog} className="diary-nutrients" aria-labelledby="diary-nutrients-title" onCancel={event=>{event.preventDefault();onClose();}}>
  <div className="diary-nutrients-header"><div><span className="diary-nutrients-kicker">FOOD DIARY</span><h2 id="diary-nutrients-title">{data?.name||'Food'}</h2></div><button type="button" className="diary-nutrients-close" onClick={onClose} aria-label="Close nutrition details">×</button></div>
  <p className="diary-nutrients-subtitle">Nutrients for the amount logged</p>
  <dl className="diary-nutrients-list">{nutrients.map(([label,key])=><div key={key}><dt>{label}</dt><dd>{format(data?.[key])}</dd></div>)}</dl>
  <p className="diary-nutrients-note">Values are estimates. Not available means this information wasn’t recorded.</p>
 </dialog>;
}
