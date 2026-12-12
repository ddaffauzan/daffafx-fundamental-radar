export default async function handler(req,res){
 if(req.method!=="POST") return res.status(405).json({error:"Method not allowed"});
 const key=process.env.GEMINI_API_KEY;
 if(!key) return res.status(503).json({error:"Pasang GEMINI_API_KEY di Vercel Environment Variables."});
 const {type,symbol,timeframe,currentPrice,context}=req.body||{};
 if(!["technical","fundamental","combined"].includes(type)||!symbol) return res.status(400).json({error:"Parameter analisis tidak valid."});
 const radarBase=(process.env.FUNDAMENTAL_RADAR_URL||"https://fundamental-radar-by-daffafx.vercel.app").replace(/\/$/,"");
 let radarData=null,radarError=null;
 if(type==="fundamental"||type==="combined"){
  try{
   const liveRes=await fetch(radarBase+"/api/live",{headers:{accept:"application/json"},cache:"no-store"});
   const live=await liveRes.json(); if(!liveRes.ok) throw new Error(live?.error||"Live Radar gagal");
   let fundamental=null;
   try{const fRes=await fetch(radarBase+"/api/fundamental",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({mode:"quick"}),cache:"no-store"});fundamental=await fRes.json();if(!fRes.ok) throw new Error(fundamental?.error||"Fundamental Radar gagal");}catch(e){radarError=e.message;}
   radarData={live,fundamental};
  }catch(e){radarError=e.message;}
 }
 const prompt=[
 "Anda adalah DaffaFX Super AI, analis pasar yang disiplin. Bahasa Indonesia. Jangan mengarang data.",
 "Instrumen: "+symbol+" | Timeframe: "+(timeframe||"M15")+" | Harga input user: "+(currentPrice||"tidak tersedia")+" | Jenis: "+type,
 "Konteks/candle OHLC dari user:\n"+String(context||"Tidak ada").slice(0,24000),
 "Fundamental Radar resmi:\n"+(radarData?JSON.stringify(radarData).slice(0,26000):"Tidak tersedia. "+(radarError||"Tidak diminta.")),
 "Teknikal: periksa candle, HH/HL/LH/LL, BOS/CHoCH, liquidity sweep, OB/FVG hanya jika bisa dibuktikan dari candle, momentum dan kualitas data. Jangan klaim DOM/order book atau volume institusional jika tidak tersedia.",
 "Fundamental: nilai kalender/news, USD/DXY/yield dari Radar; sebut timestamp/sumber jika tersedia. Combined: cek keselarasan keduanya. Jika konflik, data kurang, atau stale, pilih WAIT.",
 "Output: status data/timestamp; bias fundamental; struktur teknikal; level kunci (hanya jika dapat dihitung); skenario BUY/SELL dengan trigger, invalidasi, target; risiko/event; keputusan BUY/SELL/WAIT dan confidence dengan alasan.",
 "Jangan BUY/SELL tanpa konfirmasi kuat. Default WAIT. Jangan mengarang harga entry/SL/TP. XAUUSD: 1 pip=$0.10; 30 pips=$3.00. Bukan nasihat keuangan."
 ].join("\n\n");
 try{
  const model=process.env.GEMINI_MODEL||"gemini-2.5-flash";
  const u="https://generativelanguage.googleapis.com/v1beta/models/"+encodeURIComponent(model)+":generateContent?key="+encodeURIComponent(key);
  const rr=await fetch(u,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({contents:[{role:"user",parts:[{text:prompt}]}],generationConfig:{temperature:0.2,maxOutputTokens:2600}})});
  const out=await rr.json(); if(!rr.ok)return res.status(502).json({error:out?.error?.message||"Gemini API gagal"});
  const analysis=out?.candidates?.[0]?.content?.parts?.map(p=>p.text||"").join("\n").trim();
  if(!analysis)return res.status(502).json({error:"AI tidak mengembalikan analisis"});
  return res.status(200).json({analysis,model,radarConnected:!!radarData,radarError});
 }catch(e){return res.status(500).json({error:"Kesalahan server saat analisis."});}
}