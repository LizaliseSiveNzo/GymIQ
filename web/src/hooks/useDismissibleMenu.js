import {useEffect,useRef} from 'react';

export default function useDismissibleMenu(){
 const details=useRef(null);
 useEffect(()=>{
  function outside(event){if(details.current&&!details.current.contains(event.target))details.current.open=false;}
  function escape(event){if(event.key==='Escape'&&details.current?.open){event.preventDefault();details.current.open=false;details.current.querySelector('summary')?.focus();}}
  document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);
  return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);};
 },[]);
 const close=()=>{if(details.current)details.current.open=false;};
 const onBlur=event=>{if(!event.currentTarget.contains(event.relatedTarget))event.currentTarget.open=false;};
 return {details,close,onBlur};
}
