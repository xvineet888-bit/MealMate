"use client";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
export default function SupabaseConnectionStatus() {
  const [status,setStatus]=useState("checking"); const [detail,setDetail]=useState("Checking Supabase configuration…");
  useEffect(()=>{let alive=true;async function check(){const client=createClient();if(!client){if(alive){setStatus("not-configured");setDetail("Add the Supabase URL and publishable/anon key to .env.local, then restart the server.");}return;}const {error}=await client.from("providers").select("id",{head:true,count:"exact"}).limit(1);if(!alive)return;if(error){setStatus("error");setDetail(`Supabase credentials were found, but the providers table could not be read: ${error.message}`);}else{setStatus("connected");setDetail("Supabase is reachable and the providers table is readable. Business data operations use Supabase with row-level security.");}}void check();return()=>{alive=false}},[]);
  return <div className={`supabase-status supabase-${status}`}><div><b>Supabase backend</b><span className="supabase-status-label">{status==="checking"?"Checking":status==="not-configured"?"Not configured":status==="connected"?"Connection verified":"Needs setup"}</span></div><p>{detail}</p></div>;
}
