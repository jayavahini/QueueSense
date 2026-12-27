import {createContext,useContext,useEffect,useState} from 'react';
import * as authService from '../services/authService';
const AuthContext=createContext(null);
export function AuthProvider({children}) {
 const [user,setUser]=useState(null),[ready,setReady]=useState(false);
 useEffect(()=>{localStorage.removeItem('queuesense-user');authService.restoreSession().then(setUser).catch(()=>{}).finally(()=>setReady(true));const expired=()=>setUser(null);window.addEventListener('queuesense:expired',expired);return()=>window.removeEventListener('queuesense:expired',expired)},[]);
 const login=async credentials=>{const u=await authService.login(credentials);setUser(u);return u};
 const register=async payload=>{const u=await authService.register(payload);setUser(u);return u};
 const logout=async()=>{try{await authService.logout()}catch(e){window.alert(`Signed out on this screen, but the server could not be reached: ${e.message}`)}finally{setUser(null)}};
 return <AuthContext.Provider value={{user,ready,login,register,logout,setUser}}>{children}</AuthContext.Provider>;
}
export const useAuth=()=>useContext(AuthContext);
