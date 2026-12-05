"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { useDbMode } from "@/context/DbModeContext";

export default function LoginPage() {
  const {dbMode,setDbMode}=useDbMode();
  const [engine, setEngine] = useState("sql");
  const {login}=useAuth();
  const router = useRouter();
  function demoSignIn(event: FormEvent<HTMLFormElement>) { event.preventDefault(); const form = new FormData(event.currentTarget); const username=String(form.get("username")||"Admin user");setDbMode(engine as "sql"|"mongo");login(username);router.push("/"); }
  return <main className="login-wrap"><section className="login-art"><div className="brand"><span className="brand-mark" style={{background:"#d9fa74",color:"#123d2d"}}>✦</span><span>FORMA / GYM</span></div><div><div className="eyebrow" style={{color:"#d9fa74"}}>BUILT FOR BETTER ROUTINES</div><h1>Your gym.<br/>In great shape.</h1><p>One clear view of your members, team and daily operations. Welcome back to Forma.</p></div><span style={{color:"#afc9ba",fontSize:12}}>GYM MANAGEMENT PLATFORM · 2026</span></section><section className="login-box"><div className="eyebrow">FRONTEND PREVIEW</div><h2>Welcome</h2><p>This preview uses sample data and does not connect to your gym account.</p><form onSubmit={demoSignIn}><div className="form-control"><label htmlFor="engine">Preview database</label><select id="engine" name="engine" value={engine} onChange={event=>{setEngine(event.target.value);setDbMode(event.target.value as "sql"|"mongo")}}><option value="sql">PostgreSQL · SQL preview</option><option value="mongo">MongoDB · NoSQL preview</option></select></div><div className="form-control"><label htmlFor="username">Display name</label><input id="username" name="username" placeholder="Admin user" /></div><button className="button" style={{width:"100%",padding:13,marginTop:8}}>Open dashboard preview　→</button></form><p style={{marginTop:22,fontSize:11}}>Sample screens only · No database changes are made.</p></section></main>;
}
