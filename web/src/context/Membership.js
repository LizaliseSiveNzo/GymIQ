import {createContext, useContext} from 'react';

// Shared by the signed-in route. The server independently checks paid requests.
export const Membership = createContext({premium:false, checking:false, member:null});
export const useAccess = () => useContext(Membership);
