import{neon}from'@neondatabase/serverless'
import{asCatalogue}from'./entities.mjs'
export function createStore(databaseUrl=process.env.DATABASE_URL){
 if(!databaseUrl)throw new Error('DATABASE_URL is not configured')
 const sql=neon(databaseUrl)
 const retryRead=async(read)=>{try{return await read()}catch{return await read()}}
 return{
  async read(){const[rows,edges]=await retryRead(()=>sql.transaction([sql`SELECT * FROM entities ORDER BY id`,sql`SELECT * FROM relations ORDER BY id`]));return asCatalogue(rows,edges)},
  async layers(){return retryRead(()=>sql`SELECT id,name,summary,data FROM entities WHERE kind='dataset' ORDER BY data->>'sort_order',id`)},
  async health(){await retryRead(()=>sql`SELECT 1`);return true},
 }
}
