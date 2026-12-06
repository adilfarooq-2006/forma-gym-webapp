"use client";
import { AuthProvider } from "@/context/AuthContext";
import { DbModeProvider } from "@/context/DbModeContext";
export default function AppProviders({children}:{children:React.ReactNode}){return <AuthProvider><DbModeProvider>{children}</DbModeProvider></AuthProvider>}
