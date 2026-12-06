import { getMockRows, saveMockRows } from "@/mocks/mockApi";
import type { DbEngine } from "@/context/DbModeContext";
export type ApiEnvelope<T>={success:boolean;engine:DbEngine;data?:T;error?:{code:string;message:string};meta?:{count?:number;executionMs?:number}};
export async function apiClient<T>(engine:DbEngine,path:string,init:RequestInit={},fallback?:T):Promise<ApiEnvelope<T>>{
 if(process.env.NEXT_PUBLIC_USE_MOCKS==="true"){
  const key=`api:${path}`; const stored=localStorage.getItem(`gym_mock_${engine}_${key}`);
  if(init.method&&init.method!=="GET"){const body=init.body?JSON.parse(String(init.body)):null;const existing=stored?JSON.parse(stored):fallback;let next=existing;if(init.method==="POST"&&Array.isArray(existing))next=[body,...existing];if(init.method==="DELETE"&&Array.isArray(existing))next=existing.filter((row:Record<string,string>)=>row.id!==new URLSearchParams(path.split("?")[1]||"").get("id"));if(next!==undefined)localStorage.setItem(`gym_mock_${engine}_${key}`,JSON.stringify(next));return {success:true,engine,data:(body??next) as T,meta:{executionMs:4}}}
  const data=(stored?JSON.parse(stored):fallback) as T;return {success:true,engine,data,meta:{count:Array.isArray(data)?data.length:undefined,executionMs:4}};
 }
 const response=await fetch(`/api/${engine}${path.startsWith("/")?path:`/${path}`}`,{...init,credentials:"include",headers:{"content-type":"application/json",...init.headers}});const result=await response.json() as ApiEnvelope<T>;if(response.status===401&&typeof window!=="undefined")window.location.assign("/login");return result;
}
