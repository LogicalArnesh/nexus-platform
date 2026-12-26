"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { upload } from "@vercel/blob/client";
import QRCode from "qrcode";
import { ArrowLeft, Check, Copy, FileUp, LockKeyhole, QrCode, ShieldCheck, UploadCloud, X } from "lucide-react";

const LIMIT = 2 * 1024 * 1024 * 1024;
const bytes = (n: number) => n < 1024 ? n + " B" : n < 1048576 ? (n / 1024).toFixed(1) + " KB" : n < 1073741824 ? (n / 1048576).toFixed(1) + " MB" : (n / 1073741824).toFixed(2) + " GB";
type Created = { transferId:string; uploadSecret:string; manageSecret:string; code:string|null; shareUrl:string; expiresAt:string; files:{id:string;name:string;size:number;type:string;pathname:string}[] };

export default function DropboxPage() {
  const [files,setFiles]=useState<File[]>([]);
  const [expiry,setExpiry]=useState(3);
  const [requireCode,setRequireCode]=useState(true);
  const [oneTime,setOneTime]=useState(false);
  const [downloads,setDownloads]=useState(true);
  const [maxDownloads,setMaxDownloads]=useState("0");
  const [busy,setBusy]=useState(false);
  const [progress,setProgress]=useState<Record<string,number>>({});
  const [error,setError]=useState("");
  const [created,setCreated]=useState<Created|null>(null);
  const [qr,setQr]=useState("");
  const [copied,setCopied]=useState("");
  const [activity,setActivity]=useState<{action:string;file_id:string|null;created_at:string}[]>([]);
  const [manageBusy,setManageBusy]=useState(false);
  const [revoked,setRevoked]=useState(false);

  const total=useMemo(()=>files.reduce((n,f)=>n+f.size,0),[files]);
  function add(incoming:FileList|null) {
    if(!incoming)return;
    const next=[...files,...Array.from(incoming)];
    if(next.length>20){setError("A transfer can contain up to 20 files.");return;}
    if(next.reduce((n,f)=>n+f.size,0)>LIMIT){setError("Combined file size must be 2 GB or less.");return;}
    setFiles(next);setError("");
  }
  async function copy(value:string,key:string){await navigator.clipboard.writeText(value);setCopied(key);window.setTimeout(()=>setCopied(""),1500);}
  async function loadActivity() {
    if(!created)return;
    setManageBusy(true);
    try {
      const response=await fetch("/api/dropbox/"+created.transferId+"/events",{headers:{"x-transfer-manage":created.manageSecret},cache:"no-store"});
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||"Could not load activity.");
      setActivity(data.events||[]);
    } catch(e) { setError(e instanceof Error?e.message:"Could not load activity."); }
    finally { setManageBusy(false); }
  }
  async function revokeShare() {
    if(!created||revoked)return;
    if(!window.confirm("Revoke this transfer and invalidate all recipient sessions?"))return;
    setManageBusy(true);
    try {
      const response=await fetch("/api/dropbox/"+created.transferId+"/revoke",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({manageSecret:created.manageSecret})});
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||"Could not revoke transfer.");
      setRevoked(true);
    } catch(e) { setError(e instanceof Error?e.message:"Could not revoke transfer."); }
    finally { setManageBusy(false); }
  }
  async function create() {
    if(!files.length||busy)return;
    setBusy(true);setError("");setProgress({});setCreated(null);setQr("");
    try{
      const res=await fetch("/api/dropbox/transfers",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
        files:files.map(f=>({name:f.name,size:f.size,type:f.type})),expiryDays:expiry,requireCode,oneTimeCode:oneTime,allowDownload:downloads,maxDownloads:maxDownloads==="0"?null:Number(maxDownloads)
      })});
      const data=await res.json();if(!res.ok)throw new Error(data.error||"Could not create transfer.");
      const share=data as Created;setCreated(share);
      await Promise.all(share.files.map(async(target,index)=>{
        const source=files[index];
        await upload(target.pathname,source,{
          access:"private",handleUploadUrl:"/api/dropbox/upload",
          clientPayload:JSON.stringify({transferId:share.transferId,fileId:target.id,uploadSecret:share.uploadSecret}),
          multipart:source.size>100*1024*1024,contentType:source.type||"application/octet-stream",
          onUploadProgress:e=>setProgress(v=>({...v,[String(index)]:e.percentage}))
        });
        setProgress(v=>({...v,[String(index)]:100}));
      }));
      setQr(await QRCode.toDataURL(share.shareUrl,{width:256,margin:2,errorCorrectionLevel:"M"}));
    }catch(e){setError(e instanceof Error?e.message:"Transfer upload failed.");}
    finally{setBusy(false);}
  }

  return <main className="min-h-screen bg-[#07111d] text-white"><div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
    <Link href="/" className="mb-8 inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white"><ArrowLeft size={16}/> Back to NEXUS</Link>
    <div className="mb-8"><div className="mb-3 inline-flex items-center gap-2 rounded-full border border-cyan-300/25 bg-cyan-300/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-cyan-200"><LockKeyhole size={13}/> No account required</div><h1 className="text-4xl font-bold sm:text-5xl">NEXUS <span className="text-cyan-300">Dropbox</span></h1><p className="mt-3 max-w-2xl text-slate-400">Send photos, videos, voice notes and documents through a private share link. Up to 2 GB per transfer with optional verification and sender-controlled access.</p></div>
    {created ? <div className="grid gap-6 lg:grid-cols-[1.2fr_.8fr]">
      <section className="rounded-3xl border border-emerald-300/25 bg-slate-900/80 p-6">
        <div className="mb-4 flex items-center gap-2 text-emerald-300"><Check size={19}/> Transfer uploaded</div><h2 className="text-2xl font-semibold">Your share link is ready</h2><p className="mt-2 text-sm text-slate-400">Send the link to the recipient and share the access code separately.</p>
        <div className="mt-6 rounded-2xl border border-white/10 bg-black/20 p-4"><div className="mb-2 text-xs uppercase tracking-wider text-slate-500">Private share link</div><div className="flex flex-col gap-3 sm:flex-row"><input readOnly value={created.shareUrl} className="min-w-0 flex-1 rounded-xl border border-white/10 bg-slate-950 px-3 py-3 text-sm text-cyan-200"/><button onClick={()=>copy(created.shareUrl,"link")} className="rounded-xl bg-cyan-300 px-4 py-3 text-sm font-bold text-slate-950"><Copy size={15} className="mr-2 inline"/>{copied==="link"?"Copied":"Copy link"}</button></div></div>
        {created.code&&<div className="mt-4 rounded-2xl border border-amber-300/20 bg-amber-300/5 p-4"><div className="text-xs uppercase tracking-wider text-amber-200/70">8-digit access code</div><div className="mt-2 flex items-center justify-between"><span className="font-mono text-3xl font-bold tracking-[.22em] text-amber-200">{created.code}</span><button onClick={()=>copy(created.code||"","code")} className="rounded-lg border border-amber-300/25 px-3 py-2 text-xs">{copied==="code"?"Copied":"Copy code"}</button></div>{oneTime&&<p className="mt-2 text-xs text-amber-100/70">This code can only be used once.</p>}</div>}
        <div className="mt-4 rounded-2xl border border-white/10 bg-black/20 p-4"><div className="text-xs uppercase tracking-wider text-slate-500">Management key · keep private</div><div className="mt-2 flex flex-col gap-3 sm:flex-row"><input readOnly value={created.manageSecret} className="min-w-0 flex-1 rounded-xl border border-white/10 bg-slate-950 px-3 py-3 font-mono text-xs text-slate-300"/><button onClick={()=>copy(created.manageSecret,"manage")} className="rounded-xl border border-white/15 px-4 py-3 text-sm">{copied==="manage"?"Copied":"Copy key"}</button></div><p className="mt-2 text-xs text-slate-500">Use this key to revoke the transfer.</p></div>
        <div className="mt-5 flex flex-wrap gap-3">
          <button disabled={manageBusy||revoked} onClick={loadActivity} className="rounded-xl border border-white/15 px-4 py-3 text-sm disabled:opacity-40">{manageBusy?"Working…":"View activity"}</button>
          <button disabled={manageBusy||revoked} onClick={revokeShare} className="rounded-xl border border-red-300/25 bg-red-300/5 px-4 py-3 text-sm text-red-200 disabled:opacity-40">{revoked?"Transfer revoked":"Revoke share"}</button>
        </div>
        {revoked&&<p className="mt-3 rounded-xl border border-red-300/20 bg-red-300/5 p-3 text-sm text-red-200">The link is revoked. Existing recipient sessions have been invalidated and object deletion was requested.</p>}
        {activity.length>0&&<div className="mt-4 rounded-xl border border-white/10 p-4"><div className="mb-2 text-sm font-semibold">Recent activity</div><div className="max-h-44 space-y-2 overflow-auto">{activity.map((item,index)=><div key={index} className="flex justify-between gap-3 text-xs text-slate-400"><span>{item.action.replaceAll("_"," ")}</span><time>{new Date(item.created_at+"Z").toLocaleString()}</time></div>)}</div></div>}
        <div className="mt-6 flex flex-wrap gap-3"><Link href={"/dropbox/"+created.transferId} className="rounded-xl bg-white px-4 py-3 text-sm font-bold text-slate-950">Open recipient view</Link><button onClick={()=>{setCreated(null);setFiles([]);setProgress({});setQr("");setActivity([]);setRevoked(false);}} className="rounded-xl border border-white/15 px-4 py-3 text-sm">New transfer</button></div>
      </section>
      <aside className="rounded-3xl border border-white/10 bg-slate-900/80 p-6"><h3 className="mb-4 flex items-center gap-2 font-semibold"><QrCode size={18} className="text-cyan-300"/> Scan to open</h3>{qr&&<img src={qr} alt="Share QR code" className="mx-auto w-56 rounded-2xl bg-white p-3"/>}<p className="mt-4 text-center text-xs text-slate-500">QR contains the link only. Recipient verification is still required.</p><div className="mt-6 space-y-2 text-sm text-slate-400"><p><b className="text-white">Expires:</b> {new Date(created.expiresAt).toLocaleString()}</p><p><b className="text-white">Size:</b> {bytes(total)}</p><p><b className="text-white">Downloads:</b> {downloads?(maxDownloads==="0"?"Allowed":"Limited"):"Disabled"}</p></div></aside>
    </div>:<div className="grid gap-6 lg:grid-cols-[1.2fr_.8fr]">
      <section className="rounded-3xl border border-white/10 bg-slate-900/80 p-5 sm:p-7"><div className="mb-5 flex items-center justify-between"><h2 className="text-xl font-semibold">Choose files</h2><span className="rounded-full border border-cyan-300/20 bg-cyan-300/10 px-3 py-1 text-xs text-cyan-200">Maximum 2 GB</span></div>
        <label onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();add(e.dataTransfer.files);}} className="flex min-h-52 cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-cyan-300/25 bg-cyan-300/[0.04] px-5 text-center hover:border-cyan-300/60"><input type="file" multiple className="hidden" onChange={e=>{add(e.target.files);e.target.value="";}}/><UploadCloud size={38} className="mb-3 text-cyan-300"/><span className="text-lg font-semibold">Drop files here or browse</span><span className="mt-2 text-sm text-slate-500">Any file type · up to 20 files · combined 2 GB</span></label>
        {files.length>0&&<div className="mt-5 space-y-2">{files.map((f,i)=><div key={f.name+f.size+i} className="flex items-center gap-3 rounded-xl border border-white/10 bg-black/15 p-3"><FileUp size={18} className="shrink-0 text-cyan-300"/><div className="min-w-0 flex-1"><div className="truncate text-sm font-medium">{f.name}</div><div className="text-xs text-slate-500">{bytes(f.size)}{busy?" · "+Math.round(progress[String(i)]||0)+"%":""}</div><div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-cyan-300" style={{width:(progress[String(i)]||0)+"%"}}/></div></div>{!busy&&<button onClick={()=>setFiles(v=>v.filter((_,j)=>j!==i))} aria-label="Remove file" className="rounded-lg p-2 text-slate-500 hover:bg-white/10 hover:text-white"><X size={16}/></button>}</div>)}<div className="flex justify-between border-t border-white/10 pt-3 text-sm"><span className="text-slate-400">{files.length} file(s)</span><b className={total>LIMIT?"text-red-300":"text-white"}>{bytes(total)} / 2 GB</b></div></div>}
        {error&&<p className="mt-4 rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-sm text-red-200">{error}</p>}
        <button disabled={!files.length||busy||total>LIMIT} onClick={create} className="mt-6 w-full rounded-xl bg-cyan-300 px-5 py-4 font-bold text-slate-950 hover:bg-cyan-200 disabled:cursor-not-allowed disabled:opacity-40">{busy?"Uploading securely…":"Create secure share"}</button><p className="mt-3 text-center text-xs text-slate-500">Large files upload directly to private storage in multipart chunks.</p>
      </section>
      <section className="rounded-3xl border border-white/10 bg-slate-900/80 p-5 sm:p-7"><h2 className="mb-5 flex items-center gap-2 text-xl font-semibold"><ShieldCheck size={20} className="text-cyan-300"/> Share restrictions</h2>
        <label className="mb-5 block"><span className="mb-2 block text-sm font-medium">Link expiry</span><select value={expiry} onChange={e=>setExpiry(Number(e.target.value))} className="w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-3 text-sm"><option value={1}>1 day</option><option value={3}>3 days</option><option value={7}>7 days</option></select></label>
        <div className="space-y-4">
          <label className="flex items-start gap-3"><input type="checkbox" checked={requireCode} onChange={e=>setRequireCode(e.target.checked)} className="mt-1 accent-cyan-300"/><span><b className="block text-sm">Require access code</b><span className="text-xs text-slate-500">Recipient enters a separate 8-digit code.</span></span></label>
          <label className={"ml-7 flex items-start gap-3 "+(!requireCode?"opacity-40":"")}><input type="checkbox" disabled={!requireCode} checked={oneTime} onChange={e=>setOneTime(e.target.checked)} className="mt-1 accent-cyan-300"/><span><b className="block text-sm">One-time code</b><span className="text-xs text-slate-500">Only one successful verification.</span></span></label>
          <label className="flex items-start gap-3"><input type="checkbox" checked={downloads} onChange={e=>setDownloads(e.target.checked)} className="mt-1 accent-cyan-300"/><span><b className="block text-sm">Allow downloads</b><span className="text-xs text-slate-500">Turn off for inline preview only where supported.</span></span></label>
        </div>
        <label className="mt-5 block"><span className="mb-2 block text-sm font-medium">Maximum downloads</span><select disabled={!downloads} value={maxDownloads} onChange={e=>setMaxDownloads(e.target.value)} className="w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-3 text-sm disabled:opacity-40"><option value="0">No limit</option><option value="1">1 download</option><option value="3">3 downloads</option><option value="5">5 downloads</option><option value="10">10 downloads</option></select></label>
        {!downloads&&<p className="mt-4 rounded-xl border border-amber-300/20 bg-amber-300/5 p-3 text-xs text-amber-100/80">View-only mode deters normal downloading, but cannot prevent screenshots, external recording devices or every browser/OS capture method.</p>}
        <div className="mt-6 rounded-xl border border-white/10 bg-black/15 p-4 text-xs leading-5 text-slate-500"><b className="text-slate-300">Privacy defaults</b><p>Private storage, unguessable links, hashed access codes, short-lived device sessions, expiry checks and sender revocation.</p></div>
      </section>
    </div>}
  </div></main>;
}
