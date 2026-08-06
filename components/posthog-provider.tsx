"use client";

import { useEffect } from "react";

export function PostHogProvider({children}:{children:React.ReactNode}){
  useEffect(()=>{
    const key=process.env.NEXT_PUBLIC_POSTHOG_KEY; if(!key)return;
    void import("posthog-js").then(({default:posthog})=>posthog.init(key,{api_host:process.env.NEXT_PUBLIC_POSTHOG_HOST??"https://us.i.posthog.com",capture_pageview:true,capture_pageleave:true,autocapture:false,disable_session_recording:true,person_profiles:"identified_only",before_send:(event)=>{if(event?.properties){for(const key of ["email","prompt","content","chapter","protagonistA","protagonistB","coreElement"]){delete event.properties[key];}}return event;}}));
  },[]);
  return children;
}
