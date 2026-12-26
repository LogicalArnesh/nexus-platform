"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Download, FileText, LockKeyhole, ShieldCheck, Play, Eye, AlertTriangle } from "lucide-react";

type SharedFile = { id:string; file_name:string; content_type:string; size_bytes:number };
type Share = { id:string; expires_at:string; otp_required:number; allow_download:number; max_downloads:number|null; download_count:number; files:SharedFile[]; requireCode?:boolean };

const size = (n:number) => n < 1048576 ? (n/1024).toFixed(1)+" KB" : n < 1073741824 ? (n/1048576).toFixed(1)+" MB" : (n/1073741824).toFixed(2)+" GB";
const isType = (type:string,prefix:string) => type.toLowerCase().startsWith(prefix);
const canInline = (type:string,allowDownload:boolean) => isType(type,"image/") || isType(type,"video/") || isType(type,"audio/") || (allowDownload && type === "application/pdf");

export default function ReceiveDropboxPage({ params }: { params: Promise<{ id:string }> }) {
  const [id,setId]=useState("");
  const [share,setShare]=useState<Share|null>(null);
  const [code,setCode]=useState("");
  const [selected,setSelected]=useState<SharedFile|null>(null);
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(true);

  const refresh = useCallback(async (transferId:string) => {
    const response=await fetch("/api/dropbox/"+transferId,{cache:"no-store"});
    const data=await response.json();
    if(!response.ok) throw new Error(data.error||"This share is unavailable.");
    setShare(data);
    setSelected(null);
  },[]);

  useEffect(()=>{let alive=true;params.then(({id:transferId})=>{if(!alive)return;setId(transferId);return refresh(transferId).catch(e=>setError(e.message)).finally(()=>{if(alive)setLoading(false);});});return()=>{alive=false;};},[params,refresh]);

  useEffect(()=>{
    if(!id||!share?.files?.length)return;
    const send=(action:string)=>{void fetch("/api/dropbox/"+id+"/events",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,fileId:selected?.id})}).catch(()=>{});};
    const hidden=()=>{if(document.visibilityState==="hidden")send("viewer_page_hidden");};
    const blur=()=>send("viewer_focus_lost");
    document.addEventListener("visibilitychange",hidden);
    window.addEventListener("blur",blur);
    return()=>{document.removeEventListener("visibilitychange",hidden);window.removeEventListener("blur",blur);};
  },[id,share?.files?.length,selected?.id]);

  async function verify(){
    setError("");
    try{
      const response=await fetch("/api/dropbox/"+id,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({code})});
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||"Verification failed.");
      await refresh(id);
    }catch(e){setError(e instanceof Error?e.message:"Verification failed.");}
  }

  const allowDownload=Number(share?.allow_download)===1;
  const fileUrl=(file:SharedFile,download=false)=>"/api/dropbox/"+id+"/files/"+file.id+(download?"?download=1":"");
  const viewOnly=!!share&&!allowDownload;

  return <main className="min-h-screen bg-[#07111d] text-white"><div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
    <Link href="/dropbox" className="mb-8 inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white"><ArrowLeft size={16}/> NEXUS Dropbox</Link>
    <header className="mb-8"><div className="mb-3 inline-flex items-center gap-2 rounded-full border border-cyan-300/20 bg-cyan-300/10 px-3 py-1 text-xs uppercase tracking-wider text-cyan-200"><LockKeyhole size={13}/> Private file transfer</div><h1 className="text-3xl font-bold sm:text-4xl">You've received a file share</h1><p className="mt-2 text-slate-400">Verify to open the files sent to you. No account is required.</p></header>
    {loading?<div className="rounded-2xl border border-white/10 bg-slate-900 p-8 text-slate-400">Checking secure link…</div>:error&&!share?<div className="rounded-2xl border border-red-300/20 bg-red-300/5 p-5 text-red-200">{error}</div>:null}
    {!loading&&share?.requireCode&&<section className="mx-auto max-w-md rounded-3xl border border-white/10 bg-slate-900/80 p-6"><LockKeyhole className="mb-4 text-cyan-300" size={26}/><h2 className="text-xl font-semibold">Enter your access code</h2><p className="mt-2 text-sm text-slate-400">Ask the sender for the separate 8-digit code.</p><input value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,"").slice(0,8))} inputMode="numeric" maxLength={8} placeholder="00000000" className="mt-5 w-full rounded-xl border border-white/10 bg-slate-950 px-4 py-4 text-center font-mono text-2xl tracking-[.3em]"/>{error&&<p className="mt-3 text-sm text-red-300">{error}</p>}<button onClick={verify} disabled={code.length!==8} className="mt-4 w-full rounded-xl bg-cyan-300 py-3 font-bold text-slate-950 disabled:opacity-40">Verify and receive</button></section>}
    {!loading&&share&&!share.requireCode&&<section className="grid gap-5 lg:grid-cols-[.95fr_1.05fr]">
      <div className="rounded-3xl border border-white/10 bg-slate-900/80 p-5"><div className="mb-4 flex items-center gap-2 text-cyan-200"><ShieldCheck size={18}/> Verified transfer</div><h2 className="text-xl font-semibold">Files shared with you</h2><p className="mt-1 text-sm text-slate-400">Expires {new Date(share.expires_at).toLocaleString()}</p>
        <div className="mt-5 space-y-2">{share.files?.map(file=><div key={file.id} className={"flex items-center gap-3 rounded-xl border p-3 "+(selected?.id===file.id?"border-cyan-300/35 bg-cyan-300/5":"border-white/10 bg-black/10")}><FileText className="shrink-0 text-cyan-300" size={18}/><button onClick={()=>setSelected(file)} className="min-w-0 flex-1 text-left"><div className="truncate text-sm font-medium">{file.file_name}</div><div className="text-xs text-slate-500">{size(Number(file.size_bytes))} · {file.content_type}</div></button>{canInline(file.content_type,allowDownload)&&<button onClick={()=>setSelected(file)} className="rounded-lg border border-white/10 p-2 text-slate-300"><Eye size={16}/></button>}{allowDownload&&<a href={fileUrl(file,true)} className="rounded-lg bg-white/10 p-2 text-slate-200" aria-label="Download file"><Download size={16}/></a>}</div>)}</div>
        {!allowDownload&&<div className="mt-4 rounded-xl border border-amber-300/20 bg-amber-300/5 p-3 text-xs text-amber-100/80"><AlertTriangle size={15} className="mr-2 inline"/>The sender disabled downloads. Only supported in-browser previews are available.</div>}
      </div>
      <div className="relative min-h-[380px] overflow-hidden rounded-3xl border border-white/10 bg-slate-950 p-4" onContextMenu={viewOnly?e=>e.preventDefault():undefined}>
        {selected?<div className="relative z-10 flex h-full min-h-[340px] flex-col"><div className="mb-3 flex items-center justify-between gap-3"><div className="truncate text-sm font-semibold">{selected.file_name}</div><button onClick={()=>setSelected(null)} className="rounded-lg border border-white/10 px-3 py-1 text-xs">Close</button></div>
          {isType(selected.content_type,"image/")?<img src={fileUrl(selected)} alt={selected.file_name} className="m-auto max-h-[70vh] max-w-full object-contain"/>:
           isType(selected.content_type,"video/")?<video src={fileUrl(selected)} controls className="m-auto max-h-[70vh] max-w-full" controlsList={viewOnly?"nodownload":"nodownload"} disablePictureInPicture/>:
           isType(selected.content_type,"audio/")?<div className="m-auto w-full max-w-md rounded-2xl border border-white/10 bg-slate-900 p-6 text-center"><Play className="mx-auto mb-4 text-cyan-300" size={32}/><p className="mb-4 text-sm">{selected.file_name}</p><audio src={fileUrl(selected)} controls controlsList="nodownload" className="w-full"/></div>:
           selected.content_type==="application/pdf"&&allowDownload?<iframe title={selected.file_name} src={fileUrl(selected)} className="min-h-[70vh] w-full flex-1 rounded-xl bg-white"/>:
           <div className="m-auto text-center text-sm text-slate-400">This file cannot be previewed here.{allowDownload&&<a href={fileUrl(selected,true)} className="ml-2 text-cyan-300 underline">Download</a>}</div>}
          {viewOnly&&<div className="pointer-events-none fixed inset-0 z-20 grid select-none place-items-center overflow-hidden opacity-[0.08]"><div className="-rotate-12 whitespace-nowrap text-3xl font-black tracking-[.3em] text-cyan-100">NEXUS VIEW ONLY · NEXUS VIEW ONLY · NEXUS VIEW ONLY</div></div>}
        </div>:<div className="grid min-h-[340px] place-items-center text-center"><div><Eye className="mx-auto mb-3 text-slate-600" size={36}/><p className="text-sm text-slate-400">Choose a supported file to preview it here.</p></div></div>}
      </div>
    </section>}
    {!loading&&share?.requireCode===false&&null}
    {!loading&&share&&!share.requireCode&&<div className="mt-4 text-xs text-slate-600">Access is tied to this browser session. Do not share this device session with others.</div>}
    <footer className="mt-10 border-t border-white/10 pt-5 text-xs text-slate-600">NEXUS Dropbox · Private transfer · Link expiry and sender revocation are enforced server-side.</footer>
  </div></main>;
}
