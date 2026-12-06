"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useDbMode } from "@/context/DbModeContext";
import { useAuth } from "@/context/AuthContext";

export default function DashboardTopbar(){
 const {dbMode,setDbMode}=useDbMode();const {user,logout}=useAuth();const [notice,setNotice]=useState("");const router=useRouter();
 useEffect(()=>{const changed=()=>{setNotice(`Switched active database to ${dbMode==="sql"?"MongoDB":"PostgreSQL"}`);window.setTimeout(()=>setNotice(""),2200)};window.addEventListener("gym-db-mode-change",changed);return()=>window.removeEventListener("gym-db-mode-change",changed)},[dbMode]);
 return <><header className="topbar"><div className="crumb"><span className="mobile-menu">☰　</span>Workspace　/　<b>Gym management</b></div><div className="top-actions"><select aria-label="Database engine" className="engine-select" value={dbMode} onChange={e=>setDbMode(e.target.value as "sql"|"mongo")}><option value="sql">● PostgreSQL · SQL</option><option value="mongo">● MongoDB · NoSQL</option></select><div className="avatar">{(user?.fullName||"Admin").slice(0,2).toUpperCase()}</div><div className="user-meta"><strong>{user?.fullName||"Admin user"}</strong><span>{user?.role||"Demo session"}</span></div><button className="button light" onClick={()=>{logout();router.push("/login")}}>Logout</button></div></header>{notice&&<div role="status" style={{position:"fixed",top:85,right:24,zIndex:10,background:"#123d2d",color:"white",padding:"12px 16px",borderRadius:10}}>{notice}</div>}</>;
}
