import {createContext, useContext} from 'react';

export const TimerAccess = createContext({openTimer:()=>{}, timerRunning:false});
export const useTimerAccess = () => useContext(TimerAccess);

