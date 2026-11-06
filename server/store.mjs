import{neon}from'@neondatabase/serverless'
import{asCatalogue}from'./entities.mjs'
export function createStore(databaseUrl=process.env.DATABASE_URL){
 if(!databaseUrl)throw new Error('DATABASE_URL is not configured')
 const sql=neon(databaseUrl)
 const retryRead=async(read)=>{try{return await read()}catch{return await read()}}
 return{
  async read(){const[rows,edges]=await retryRead(()=>sql.transaction([sql`SELECT * FROM entities ORDER BY id`,sql`SELECT * FROM relations ORDER BY id`]));return asCatalogue(rows,edges)},
  async index(){
   // Project in Postgres: large curves, polygons and article bodies never travel
   // through the index query. A repeatable snapshot keeps rows and edges aligned.
   const[rows,edges]=await retryRead(()=>sql.transaction([
    sql`SELECT id,kind,category_id,name,scientific_name,summary,older_bp,younger_bp,updated_at::text AS updated_at,
      CASE WHEN kind='category' THEN data ELSE jsonb_build_object(
       'date_text',data->'date_text','regions',coalesce(data->'regions','[]'::jsonb),
       'geometries',coalesce((SELECT jsonb_agg(g) FROM jsonb_array_elements(coalesce(data->'geometries','[]'::jsonb)) g WHERE g->'geometry'->>'type'='Point' AND g->>'role'='location'),'[]'::jsonb)) END AS data
      FROM entities WHERE kind<>'dataset' ORDER BY id`,
    sql`SELECT id,from_id,to_id,kind,description FROM relations ORDER BY id`,
   ],{isolationLevel:'RepeatableRead',readOnly:true}));return asCatalogue(rows,edges)
  },
  async entity(id){const rows=await retryRead(()=>sql`SELECT id,kind,category_id,name,scientific_name,summary,body,older_bp,younger_bp,updated_at::text AS updated_at,
    jsonb_build_object('date_text',data->'date_text','regions',coalesce(data->'regions','[]'::jsonb),'references',coalesce(data->'references','[]'::jsonb),'series',coalesce(data->'series','[]'::jsonb),
      'geometries',coalesce((SELECT jsonb_agg(g) FROM jsonb_array_elements(coalesce(data->'geometries','[]'::jsonb)) g WHERE g->'geometry'->>'type'='Point' AND g->>'role'='location'),'[]'::jsonb)) AS data
    FROM entities WHERE id=${id} AND kind NOT IN ('category','dataset')`);if(!rows.length)return null;const data=asCatalogue(rows,[]);return{entity:data.entities[0],sources:data.sources,revision:data.revision}},
  async layers(){return retryRead(()=>sql`SELECT id,name,summary,data FROM entities WHERE kind='dataset' ORDER BY data->>'sort_order',id`)},
  async health(){await retryRead(()=>sql`SELECT 1`);return true},
 }
}
