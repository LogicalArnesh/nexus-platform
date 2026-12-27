import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import QRCode from "qrcode";

export type PassPdfInput = {
  token: string; passUrl?: string; publicId: string; attendeeName: string;
  attendeeEmail?: string; attendeePhone?: string; organization?: string; designation?: string; city?: string;
  eventName: string; venue?: string; startsAt?: string; endsAt?: string; category?: string;
  paymentAmount?: string; paymentReference?: string; paymentUtr?: string;
};
function clean(value?: string | null, fallback = "Not provided") {
  return (value || fallback).replace(/\\s+/g, " ").normalize("NFKD").replace(/[^\\x20-\\x7E]/g, "?").trim().slice(0, 100);
}
function baseUrl() {
  const host = process.env.NEXT_PUBLIC_APP_URL || process.env.VERCEL_PROJECT_PRODUCTION_URL || "https://nexusai-three-mauve.vercel.app";
  return (host.startsWith("http") ? host : `https://${host}`).replace(/\\/+$/, "");
}
function dateLabel(value?: string) {
  if (!value) return "To be announced";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? clean(value) : d.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
}
export async function generatePassPdf(input: PassPdfInput): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`NEXUS Event Pass - ${input.publicId}`); pdf.setAuthor("NEXUS Events");
  pdf.setSubject(`Single-admission pass for ${input.eventName}`);
  const page = pdf.addPage([612, 792]); const { width, height } = page.getSize();
  const regular = await pdf.embedFont(StandardFonts.Helvetica); const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(.035,.075,.12), body = rgb(.08,.13,.2), muted = rgb(.39,.47,.56), cyan = rgb(.04,.63,.72), emerald = rgb(.05,.55,.39), line = rgb(.87,.9,.93), pale = rgb(.95,.97,.99);
  page.drawRectangle({x:0,y:0,width,height,color:rgb(.93,.95,.97)});
  page.drawRectangle({x:26,y:26,width:width-52,height:height-52,color:rgb(1,1,1),borderColor:rgb(.83,.87,.91),borderWidth:1});
  page.drawRectangle({x:26,y:height-190,width:width-52,height:164,color:ink});
  page.drawRectangle({x:26,y:height-30,width:width-52,height:4,color:cyan});
  page.drawText("NEXUS",{x:52,y:height-68,size:13,font:bold,color:rgb(.5,.91,.96)});
  page.drawText("EVENT ACCESS",{x:52,y:height-91,size:8,font:bold,color:rgb(.67,.76,.86)});
  page.drawText("DIGITAL ADMISSION PASS",{x:52,y:height-126,size:22,font:bold,color:rgb(1,1,1)});
  page.drawText("Present your live digital QR at the gate.",{x:52,y:height-151,size:10,font:regular,color:rgb(.76,.84,.91)});
  page.drawText(clean(input.eventName,"Event"),{x:52,y:height-229,size:21,font:bold,color:body,maxWidth:500});
  page.drawText("ATTENDEE",{x:52,y:height-263,size:8,font:bold,color:muted});
  page.drawText(clean(input.attendeeName),{x:52,y:height-289,size:18,font:bold,color:ink,maxWidth:500});
  page.drawLine({start:{x:52,y:height-306},end:{x:560,y:height-306},thickness:1,color:line});
  const rows:[string,string,number,number][]=[
    ["PASS REFERENCE",clean(input.publicId),52,height-335],["TICKET CATEGORY",clean(input.category,"General"),310,height-335],
    ["EMAIL",clean(input.attendeeEmail),52,height-389],["PHONE",clean(input.attendeePhone),310,height-389],
    ["ORGANIZATION",clean(input.organization),52,height-443],["DESIGNATION",clean(input.designation),310,height-443],
    ["VENUE",clean(input.venue),52,height-497],["CITY",clean(input.city),310,height-497],
    ["STARTS",dateLabel(input.startsAt),52,height-551],["ENDS",dateLabel(input.endsAt),310,height-551],
  ];
  for(const [label,value,x,y] of rows){page.drawText(label,{x,y,size:7,font:bold,color:muted});page.drawText(value,{x,y:y-17,size:9,font:regular,color:body,maxWidth:230});}
  if(input.paymentReference){
    page.drawRectangle({x:52,y:190,width:508,height:35,color:rgb(.9,.97,.94),borderColor:rgb(.76,.9,.84),borderWidth:.7});
    page.drawText(`PAYMENT VERIFIED · INR ${clean(input.paymentAmount,"0.00")}`,{x:64,y:211,size:8,font:bold,color:emerald});
    page.drawText(`REF ${clean(input.paymentReference)} · UTR ${clean(input.paymentUtr)}`,{x:64,y:198,size:7,font:regular,color:muted,maxWidth:480});
  }
  page.drawRectangle({x:52,y:55,width:508,height:112,color:pale,borderColor:line,borderWidth:1});
  const liveUrl=input.passUrl || `${baseUrl()}/v/${input.token}`;
  const qr=await QRCode.toBuffer(liveUrl,{type:"png",errorCorrectionLevel:"H",width:420,margin:1});
  const qrImage=await pdf.embedPng(qr); page.drawImage(qrImage,{x:66,y:64,width:94,height:94});
  page.drawText("OPEN YOUR LIVE PASS",{x:176,y:139,size:9,font:bold,color:cyan});
  page.drawText("Scan this printed code to open your private pass page.",{x:176,y:120,size:8,font:regular,color:body,maxWidth:365});
  page.drawText("At the gate, display the refreshing QR on your screen.",{x:176,y:104,size:8,font:regular,color:body,maxWidth:365});
  page.drawText("Single admission · one entry · one exit · no re-entry",{x:176,y:84,size:8,font:bold,color:muted,maxWidth:365});
  page.drawText("Keep the live pass link private. Printed QR opens the digital pass; it is not the gate credential.",{x:52,y:40,size:6.5,font:regular,color:muted,maxWidth:508});
  return pdf.save();
}
