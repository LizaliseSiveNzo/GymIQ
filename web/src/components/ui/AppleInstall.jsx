import React,{useEffect,useId,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {QRCodeSVG} from 'qrcode.react';
import {appleGuideUrl,appleInstallMode} from '../../lib/appleInstall.js';

const paths={
  share:'M12 15V2m-4 4 4-4 4 4M7 10H4v12h16V10h-3',
  add:'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2ZM12 8v8m-4-4h8',
  close:'m6 6 12 12M6 18 18 6',
  phone:'M7 2h10q2 0 2 2v16q0 2-2 2H7q-2 0-2-2V4q0-2 2-2Zm3 17h4',
  copy:'M9 8h11v13H9zM5 16H4V3h11v1',
};
function Glyph({name}){
  return <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>;
}

function CopyLink(){
  const [status,setStatus]=useState('');
  async function copy(){
    try{await navigator.clipboard.writeText(appleGuideUrl);setStatus('copied');}
    catch{setStatus('manual');}
  }
  return <div className="apple-copy">
    <button type="button" onClick={copy}><Glyph name="copy"/>{status==='copied'?'Link copied':'Copy GymIQ link'}</button>
    <div role="status">{status==='copied'?'Paste the link into Safari on your iPhone.':status==='manual'&&<>
      <label>Press and hold to copy<input value={appleGuideUrl} readOnly onFocus={e=>e.target.select()}/></label>
    </>}</div>
  </div>;
}

export function AppleGuide({onClose}){
  const title=useId(),dialog=useRef(null);
  const mode=appleInstallMode();
  useEffect(()=>{
    const el=dialog.current;
    const previous=document.body.style.overflow;
    document.body.style.overflow='hidden';
    if(el.showModal)el.showModal();
    else el.setAttribute('open','');
    return ()=>{
      document.body.style.overflow=previous;
      el.close?.();
    };
  },[]);
  return createPortal(<dialog className="apple-guide" ref={dialog} aria-labelledby={title}
    onCancel={e=>{e.preventDefault();onClose();}}
    onClick={e=>{if(e.target===e.currentTarget)onClose();}}>
    <div className="apple-sheet">
      <div className="apple-cover">
        <button type="button" className="apple-x" aria-label="Close installation guide" onClick={onClose}><Glyph name="close"/></button>
        <img alt="" width="50" height="50" src="/apple-touch-icon.png?v=field"/>
        <h2 id={title}>GymIQ for iPhone</h2>
        <p>Add GymIQ to your Home Screen in Safari.</p>
      </div>
      <div className="apple-body">
        {mode==='other'&&<div className="apple-transfer"><QRCodeSVG value={appleGuideUrl} size={104} marginSize={3} title="Open the GymIQ guide on iPhone"/>
          <div><strong>Scan with your iPhone camera</strong><p>Open the link in Safari, then follow these steps.</p><CopyLink/></div>
        </div>}
        {mode==='browser'&&<div className="apple-transfer"><div>
          <strong>First, open GymIQ in Safari</strong>
          <p>Choose Open in Safari from your browser menu, or copy this link and paste it into Safari.</p><CopyLink/>
        </div></div>}
        <ol className="apple-steps">
          <li><span><Glyph name="share"/></span><div><strong>1. Tap Share in Safari</strong><p>Look for the square with an arrow. If it’s hidden, open the page menu next to the address bar and tap Share.</p></div></li>
          <li><span><Glyph name="add"/></span><div><strong>2. Tap Add to Home Screen</strong><p>Scroll down the list. If it’s missing, tap Edit Actions and add it there.</p></div></li>
          <li><span><img alt="" width="42" height="42" src="/apple-touch-icon.png?v=field"/></span><div><strong>3. Confirm and open GymIQ</strong><p>Turn on <b>Open as Web App</b> if shown, then tap <b>Add</b>. Tap the GymIQ icon on your Home Screen to start.</p></div></li>
        </ol>
        <p className="apple-tip">Already a member? Sign in with the same account if asked. Choose <b>Keep me signed in</b> on your own phone.</p>
        <button type="button" className="apple-done" onClick={onClose}>Got it</button>
      </div>
    </div>
  </dialog>,document.body);
}

export function AppleButton({className='',children='Install on iPhone',icon='phone'}){
  const [open,setOpen]=useState(false);
  return <>
    <button type="button" className={'apple-trigger '+className} aria-haspopup="dialog" onClick={()=>setOpen(true)}><Glyph name={icon}/><span>{children}</span></button>
    {open&&<AppleGuide onClose={()=>setOpen(false)}/>}
  </>;
}

export function AppleAccount(){
  return <section className="account-panel apple-account" aria-label="GymIQ for iPhone">
    <div className="apple-cover">
      <img alt="" width="46" height="46" src="/apple-touch-icon.png?v=field"/>
      <h2>GymIQ for iPhone</h2>
      <p>Add GymIQ to your Home Screen for one-tap access to training, meals, runs and coaching.</p>
    </div>
    <AppleButton/>
    <p>Use Safari. No App Store download needed. Keep GymIQ open and your screen on when recording a run. Apple Health sync isn’t available in the web app.</p>
  </section>;
}
