export default async function handler(req,res){
  res.setHeader("Cache-Control","s-maxage=180, stale-while-revalidate=300");
  if(req.method!=="GET") return res.status(405).json({ok:false,error:"Use GET"});
  const id=String(req.query?.channelId||"").trim();
  if(!/^UC[A-Za-z0-9_-]{10,}$/.test(id)) return res.status(400).json({ok:false,error:"Invalid YouTube channel ID"});
  try {
    const response=await fetch("https://www.youtube.com/feeds/videos.xml?channel_id="+encodeURIComponent(id),{
      headers:{"User-Agent":"Mozilla/5.0 DAFFAFX/1.0"},
      signal:AbortSignal.timeout(9000)
    });
    if(!response.ok) throw new Error("YouTube RSS HTTP "+response.status);
    const xml=await response.text();
    const videos=[...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].slice(0,8).map(match=>{
      const block=match[1];
      const get=(tag)=>{
        const found=block.match(new RegExp("<"+tag+"[^>]*>([\\s\\S]*?)</"+tag+">","i"));
        return found ? found[1].replace(/<!\[CDATA\[|\]\]>/g,"").replace(/&amp;/g,"&").replace(/&quot;/g,'"').trim() : "";
      };
      const videoMatch=block.match(/<yt:videoId>([^<]+)<\/yt:videoId>/);
      const videoId=videoMatch ? videoMatch[1] : "";
      return videoId ? {videoId,title:get("title"),pubDate:get("published"),url:"https://www.youtube.com/watch?v="+videoId,source:"YouTube Official RSS"} : null;
    }).filter(Boolean);
    return res.status(200).json({ok:true,channelId:id,videos,updatedAt:Date.now()});
  } catch(error) {
    return res.status(502).json({ok:false,error:String(error?.message||error),videos:[]});
  }
}