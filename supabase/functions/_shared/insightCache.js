export function cacheFresh(row,now=Date.now()){
 if(!row||!Number.isFinite(Date.parse(row.updated_at)))return false;
 const age=now-Date.parse(row.updated_at);
 const empty=Array.isArray(row.videos)&&!row.videos.length&&(!row.sources||!row.sources.length);
 const lifetime=row.status==='unavailable'||row.status==='partial'?60000:empty?3600000:7*86400000;
 return age>=0&&age<lifetime;
}
