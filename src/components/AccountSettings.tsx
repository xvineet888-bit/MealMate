"use client";
import {useEffect,useState} from "react";
import {createClient} from "@/lib/supabase/client";
export default function AccountSettings({userId}:{userId:string}){
 const [name,setName]=useState(""),[phone,setPhone]=useState(""),[email,setEmail]=useState(""),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false);
 useEffect(()=>{const sb=createClient();if(!sb)return;void sb.from("profiles").select("full_name,phone").eq("id",userId).single().then(({data,error})=>{setName(data?.full_name||"");setPhone(data?.phone||"");if(error)setNotice(error.message)});void sb.auth.getUser().then(({data})=>setEmail(data.user?.email||""))},[userId]);
 async function save(e:React.FormEvent){e.preventDefault();const sb=createClient();if(!sb)return;setBusy(true);const {error}=await sb.from("profiles").update({full_name:name.trim(),phone:phone.trim()||null}).eq("id",userId).select("id").single();setBusy(false);setNotice(error?.message||"Profile saved.")}
 return <section className="v2-panel"><h2>Account settings</h2><form className="v2-form" onSubmit={save}><label>Full name<input className="field" value={name} onChange={e=>setName(e.target.value)} minLength={2} maxLength={80} required/></label><label>Phone<input className="field" type="tel" value={phone} onChange={e=>setPhone(e.target.value)} maxLength={30}/></label><label>Email<input className="field" readOnly value={email}/></label><button className="btn btn-dark" disabled={busy}>Save profile</button></form><a className="btn btn-outline" href="/forgot-password">Reset password</a>{notice&&<p role="status">{notice}</p>}</section>
}
