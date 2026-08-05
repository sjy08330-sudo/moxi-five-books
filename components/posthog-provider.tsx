"use client";

import { useEffect } from "react";

export function PostHogProvider({children}:{children:React.ReactNode}){
  useEffect(()=>{
    const key=process.env.NEXT_PUBLIC_POSTHOG_KEY; if(!key)return;
    void import("posthog-js").then(({default:posthog})=>posthog.init(key,{api_host:process.env.NEXT_PUBLIC_POSTHOG_HOST??"https://us.i.posthog.com",capture_pageview:true,capture_pageleave:true,disable_session_recording:true,person_profiles:"identified_only",before_send:(event)=>{if(event?.properties){delete event.properties.email;delete event.properties.prompt;delete event.properties.content;}return event;}}));
  },[]);
  return children;
}
