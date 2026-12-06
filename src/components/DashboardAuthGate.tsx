"use client";
import {useEffect} from "react";import {usePathname,useRouter} from "next/navigation";import {useAuth} from "@/context/AuthContext";
export default function DashboardAuthGate({children}:{children:React.ReactNode}){const {user,ready}=useAuth();const router=useRouter();const path=usePathname();useEffect(()=>{if(ready&&!user)router.replace(`/login?next=${encodeURIComponent(path)}`)},[ready,user,path,router]);if(!ready||!user)return <div className="page"><p className="subheading">Opening your preview…</p></div>;return children}
