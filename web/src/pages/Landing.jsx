import React from 'react';
import {AppleGuide} from '../components/ui/AppleInstall.jsx';
import {appleInstallMode} from '../lib/appleInstall.js';
import { Navigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import HomePage from './HomePage.jsx';

export default function Landing() {
  const { session } = useAuth();
  const [params,setParams]=useSearchParams();
  if(params.get('install')==='iphone'&&appleInstallMode()!=='installed'){
    const close=()=>{const next=new URLSearchParams(params);next.delete('install');setParams(next,{replace:true});};
    return <><HomePage/><AppleGuide onClose={close}/></>;
  }
  return session ? <Navigate to="/workout" replace /> : <HomePage />;
}
