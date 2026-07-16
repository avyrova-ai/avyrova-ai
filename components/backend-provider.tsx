"use client";
import { createContext, useContext, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { subscribeToOrganization } from "@/lib/supabase/realtime";
import { useAppStore } from "@/store/app-store";
import type { WorkspacePayload } from "@/lib/backend/load-workspace";

type BackendContextValue={configured:boolean;payload:WorkspacePayload|null};
const BackendContext=createContext<BackendContextValue>({configured:false,payload:null});
export const useBackend=()=>useContext(BackendContext);
export function BackendProvider({configured,payload,children}:{configured:boolean;payload:WorkspacePayload|null;children:React.ReactNode}){
  const router=useRouter();const hydrate=useAppStore(s=>s.hydrateBackend);
  useEffect(()=>{if(payload)hydrate(payload)},[payload,hydrate]);
  useEffect(()=>{
    if(!configured||!payload)return;
    let refreshTimer:ReturnType<typeof setTimeout>|undefined;
    const unsubscribe=subscribeToOrganization(payload.organizationId,()=>{
      clearTimeout(refreshTimer);
      refreshTimer=setTimeout(()=>router.refresh(),150);
    });
    return()=>{clearTimeout(refreshTimer);unsubscribe()};
  },[configured,payload,router]);
  const value=useMemo(()=>({configured,payload}),[configured,payload]);
  return <BackendContext.Provider value={value}>{children}</BackendContext.Provider>;
}
