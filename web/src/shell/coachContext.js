import {createContext, useContext} from 'react';

export const CoachPageContext=createContext(()=>{});
export const useCoachPageContext=()=>useContext(CoachPageContext);

