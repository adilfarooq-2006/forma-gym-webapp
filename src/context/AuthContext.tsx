"use client";
import { createContext,useContext,useEffect,useMemo,useState } from "react";
export type DemoUser={username:string;fullName:string;role:"ADMIN"};
type AuthValue={user:DemoUser|null;ready:boolean;login:(username:string)=>void;logout:()=>void};
const AuthContext=createContext<AuthValue|null>(null);
export function AuthProvider({children}:{children:React.ReactNode}){const [user,setUser]=useState<DemoUser|null>(null);const [ready,setReady]=useState(false);useEffect(()=>{try{const raw=localStorage.getItem("gym_demo_session");if(raw){const parsed=JSON.parse(raw) as Partial<DemoUser>;setUser({username:parsed.username||"admin",fullName:parsed.fullName||"Admin user",role:"ADMIN"})}}catch{}setReady(true)},[]);const value=useMemo(()=>({user,ready,login:(username:string)=>{const next={username,fullName:username||"Admin user",role:"ADMIN" as const};localStorage.setItem("gym_demo_session",JSON.stringify(next));setUser(next)},logout:()=>{localStorage.removeItem("gym_demo_session");setUser(null)}}),[user,ready]);return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>}
export function useAuth(){const value=useContext(AuthContext);if(!value)throw new Error("useAuth must be used inside AuthProvider");return value}
