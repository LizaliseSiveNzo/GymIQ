import React from 'react';
import {AppleGuide} from '../components/ui/AppleInstall.jsx';
import {appleInstallMode} from '../lib/appleInstall.js';
import { Navigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import {offerCampaign,afterAuth} from '../lib/offerIntent.js';
import HomePage from './HomePage.jsx';

export default function Landing() {
  const { session } = useAuth();
  const [params,setParams]=useSearchParams();
  if(params.get('install')==='iphone'&&appleInstallMode()!=='installed'){
    const close=()=>{const next=new URLSearchParams(params);next.delete('install');setParams(next,{replace:true});};
    return <><HomePage/><AppleGuide onClose={close}/></>;
  }
  const path = offerCampaign(params.get('ref'));
  if (path) return <Navigate to={path+'?'+params} replace/>;
  return session ? <Navigate to={afterAuth(params.get('intent')==='upgrade')} replace /> : <HomePage />;
}
