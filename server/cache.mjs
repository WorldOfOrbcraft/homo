import{cacheControl,cacheHeaders}from'@dajiaohuang/orbcraft/server'
// Read caching for database-backed routes. Every database read wakes the Neon compute, which then stays
// billable until its idle timeout, so page-visible reads are served by the Vercel CDN: fresh for a bounded
// time, refreshed in the background (stale-while-revalidate) and kept as the answer while the database
// fails (stale-if-error). A write reaches readers within the CDN freshness window, without a redeploy.
const DAY=86400,MONTH=30*DAY
// Browsers revalidate after a minute; ETag answers keep that cheap.
const browser=(maxAge=60)=>({public:true,maxAge,staleWhileRevalidate:DAY,staleIfError:MONTH})
const cdn=sMaxAge=>({public:true,sMaxAge,staleWhileRevalidate:7*DAY,staleIfError:MONTH})
const policy=(sMaxAge,browserMaxAge)=>cacheHeaders(browser(browserMaxAge),cdn(sMaxAge))
export const CACHE={
 // Catalogue index, categories, full catalogue and content packs: a write shows within 6 hours. Each CDN
 // revalidation wakes the compute for its whole idle timeout (5 minutes), so freshness is traded for idle time.
 live:policy(21600),
 // Map source list: dataset entities change rarely.
 layers:policy(21600,600),
 // URLs that name the version they read (entity `v=updatedAt`, geometry `rev=` catalogue revision):
 // a later write changes the URL, so the CDN keeps them a week.
 versioned:policy(7*DAY,DAY),
 // Health, errors and anything not listed: never stored, so a cached good answer outlives a failure.
 none:cacheHeaders({noStore:true,maxAge:0},{noStore:true}),
}
export const NO_STORE=cacheControl({noStore:true,maxAge:0})
// Policy for a successful database-backed read.
export function readPolicy(path,url){
 const params=url.searchParams
 if(path==='/api/health')return CACHE.none
 if(path==='/api/map-layers')return CACHE.layers
 if(path==='/api/political-geometry'||path==='/api/spatial-geometry')return params.has('rev')?CACHE.versioned:CACHE.live
 if(path==='/api/entity'||path.startsWith('/api/entities/'))return params.has('v')?CACHE.versioned:CACHE.live
 return CACHE.live
}
