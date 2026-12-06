"use client";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
export type DbEngine = "sql" | "mongo";
type DbModeValue = { dbMode: DbEngine; setDbMode: (mode: DbEngine) => void; toggleDbMode: () => void; engineHealth: { connected: boolean; latencyMs: number } };
const DbModeContext = createContext<DbModeValue | null>(null);
export function DbModeProvider({ children }: { children: React.ReactNode }) { const [dbMode,set]=useState<DbEngine>("sql"); const [ready,setReady]=useState(false); useEffect(()=>{const value=localStorage.getItem("gym_db_engine");if(value==="sql"||value==="mongo")set(value);setReady(true)},[]); const setDbMode=(value:DbEngine)=>{set(value);localStorage.setItem("gym_db_engine",value);window.dispatchEvent(new Event("gym-db-mode-change"))}; const value=useMemo(()=>({dbMode,setDbMode,toggleDbMode:()=>setDbMode(dbMode==="sql"?"mongo":"sql"),engineHealth:{connected:ready,latencyMs:ready?12:0}}),[dbMode,ready]); return <DbModeContext.Provider value={value}>{children}</DbModeContext.Provider> }
export function useDbMode(){const context=useContext(DbModeContext);if(!context)throw new Error("useDbMode must be used within DbModeProvider");return context}
