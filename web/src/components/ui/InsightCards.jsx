import {useEffect, useRef} from 'react';
import FoodImage from './FoodImage.jsx';

const paths = {
  exercise:'m7 7 10 10M4 13l-2-2 9-9 2 2-9 9Zm7 7 9-9 2 2-9 9-2-2ZM3 6l3-3m12 18 3-3',
  meal:'M3 3v6a4 4 0 0 0 8 0V3M7 3v18M20 3c-4 0-5 5-5 11h5m0-11v18',
  story:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM16 8l-2.5 5.5L8 16l2.5-5.5Z',
  bookmark:'M5 21V5q0-2 2-2h10q2 0 2 2v16l-7-4Z',
  search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0ZM16 16l5 5',
  filter:'M3 6h9m4 0h5M3 12h3m4 0h11M3 18h10m4 0h4M14 4v4M8 10v4m7 2v4',
  arrow:'M6 18 18 6M7 6h11v11', next:'m9 6 6 6-6 6', close:'M6 6l12 12M6 18 18 6',
  refresh:'M20 10a8 8 0 1 0-1 6M20 4v6h-6',
  chat:'M21 11a9 9 0 0 1-13 8l-5 2 1-5a9 9 0 1 1 17-5Z',
};
export function Icon({name}) {
  return <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <path d={paths[name]}/>
  </svg>;
}

export function InsightRow({item, onSelect}) {
  return <button type="button" className="gi-row" onClick={()=>onSelect(item)} aria-haspopup="dialog">
    <span className="gi-tile">
      <Icon name={item.kind}/>
      {item.foodId ? <FoodImage foodId={item.foodId}/> : item.image &&
        <img src={item.image} alt="" loading="lazy" onError={e=>e.currentTarget.hidden=true}/>}
    </span>
    <span><strong>{item.title}</strong><small>{item.meta}</small></span><Icon name="next"/>
  </button>;
}

export function InsightResults({items, heading, featured, onSelect, isSaved, toggle}) {
  const rows = items.filter(item=>item !== featured);
  return <>
    {featured && <div className="gi-hero">
      <img alt="" className="gi-mainimage" src={featured.cover}/>
      <button type="button" className="gi-open" onClick={()=>onSelect(featured)} aria-haspopup="dialog">
        <span className="gi-badge"><Icon name={featured.kind}/>{featured.label}</span>
        <span className="gi-htext">
          <span><strong>{featured.title}</strong><small>{featured.meta}</small></span>
          <span className="gi-go"><Icon name="arrow"/></span>
        </span>
      </button>
      <button type="button" className="gi-book" aria-label={'Save '+featured.title}
        aria-pressed={isSaved(featured)} onClick={()=>toggle(featured)}><Icon name="bookmark"/></button>
    </div>}
    {rows.length > 0 && <div className="gi-section"><h2>{heading}</h2></div>}
    {rows.map(item=><InsightRow key={item.id} item={item} onSelect={onSelect}/>)}
  </>;
}

export function InsightSheet({item, onClose, children}) {
  const ref = useRef(null);
  useEffect(()=>{
    const dialog = ref.current;
    dialog.showModal();
    return ()=>dialog.close();
  },[]);
  return <dialog ref={ref} className={item?.kind==='story'?'gi-sheet iq-dialog':'gi-sheet'} aria-labelledby="insight-sheet-title"
    onCancel={e=>{if(e.target===ref.current) onClose()}} onClick={e=>{if(e.target===ref.current) onClose()}}>
    <div>
      <button type="button" className="gi-x" aria-label="Close" onClick={onClose}><Icon name="close"/></button>
      {item?.kind==='story' ? null : item ? <div className="gi-cover">
        <img className="gi-mainimage" alt="" src={item.cover}/>
        <small>{item.label}</small><h2 id="insight-sheet-title">{item.title}</h2>
      </div> : <h2 id="insight-sheet-title">Saved</h2>}
      <div className="gi-inner">{children}</div>
    </div>
  </dialog>;
}
