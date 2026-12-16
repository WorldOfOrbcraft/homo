import{neon}from'@neondatabase/serverless'
import{asCatalogue}from'./entities.mjs'
import{retry}from'@dajiaohuang/orbcraft/data/concurrency'
import{iceExtentRoles}from'../shared/spatialGeometry.mjs'
export function createStore(databaseUrl=process.env.DATABASE_URL){
 if(!databaseUrl)throw new Error('DATABASE_URL is not configured')
 const sql=neon(databaseUrl)
 return createReadStore(sql,queries=>sql.transaction(queries(sql),{isolationLevel:'RepeatableRead',readOnly:true}))
}
export function createReadStore(sql,snapshot){
 const locations=sql`coalesce((SELECT jsonb_agg(g)
   FROM jsonb_array_elements(CASE WHEN jsonb_typeof(data->'geometries')='array' THEN data->'geometries' ELSE '[]'::jsonb END) g
   WHERE g->'geometry'->>'type'='Point' AND g->>'role'='location'),'[]'::jsonb)`
 // An article: the body, references, curves and point locations; large polygons stay in the database.
 const article=sql`id,kind,category_id,name,scientific_name,summary,body,older_bp,younger_bp,updated_at::text AS updated_at,
    jsonb_build_object('date_text',data->'date_text','regions',coalesce(data->'regions','[]'::jsonb),'aliases',data->'aliases','references',coalesce(data->'references','[]'::jsonb),'series',coalesce(data->'series','[]'::jsonb),
      'geometries',${locations},'haplogroup',data->'haplogroup','ancestry',data->'ancestry','ancient_sample',data->'ancient_sample','event',data->'event',
      'haplogroup_survey',data->'haplogroup_survey',
      'legs',data->'legs','dispersal_subject',data->'dispersal_subject') AS data`
 // Each read gets one immediate second attempt after any error.
 const retryRead=read=>retry(()=>read(),{attempts:2})
 return{
  async read({pack=false}={}){const[rows,edges]=await retryRead(()=>snapshot(sql=>[sql`SELECT id,kind,category_id,name,scientific_name,summary,
    CASE WHEN ${pack} THEN NULL ELSE body END AS body,older_bp,younger_bp,created_at,updated_at,
    (CASE WHEN ${pack} THEN data - 'geometries' - 'series' ELSE data - 'geometries' END)
      || jsonb_build_object('geometries',${locations}) AS data
    FROM entities WHERE kind<>'dataset' ORDER BY id`,sql`SELECT * FROM relations ORDER BY id` ]));return asCatalogue(rows,edges)},
  async index(){
   // Project in Postgres: large curves, polygons and article bodies never travel
   // through the index query. A repeatable snapshot keeps rows and edges aligned.
   const[rows,edges]=await retryRead(()=>snapshot(sql=>[
    sql`SELECT id,kind,category_id,name,scientific_name,summary,older_bp,younger_bp,updated_at::text AS updated_at,
      CASE WHEN kind='category' THEN data ELSE jsonb_build_object(
       'date_text',data->'date_text','regions',coalesce(data->'regions','[]'::jsonb),'aliases',data->'aliases',
       'geometries',${locations},'haplogroup',data->'haplogroup','ancient_sample',data->'ancient_sample',
       'haplogroup_survey',data->'haplogroup_survey',
       'legs',data->'legs','dispersal_subject',data->'dispersal_subject',
       'references',CASE WHEN kind='migration' AND data ? 'legs' THEN data->'references' END) END AS data
      FROM entities WHERE kind<>'dataset' ORDER BY id`,
    sql`SELECT id,from_id,to_id,kind,description,older_bp,younger_bp FROM relations ORDER BY id`,
   ]));return asCatalogue(rows,edges)
  },
  async entity(id){const rows=await retryRead(()=>sql`SELECT ${article} FROM entities WHERE id=${id} AND kind NOT IN ('category','dataset')`);if(!rows.length)return null;const data=asCatalogue(rows,[]);return{entity:data.entities[0],sources:data.sources,revision:data.revision}},
  // Every article in one read, for scripts/snapshot.mjs; each is shaped exactly as entity(id) answers it.
  async articles(){const rows=await retryRead(()=>sql`SELECT ${article} FROM entities WHERE kind NOT IN ('category','dataset') ORDER BY id`);return rows.map(row=>{const data=asCatalogue([row],[]);return{entity:data.entities[0],sources:data.sources,revision:data.revision}})},
  async layers(){return retryRead(()=>sql`SELECT id,name,summary,updated_at::text AS "updatedAt",data - 'geometries' - 'series' AS data FROM entities WHERE kind='dataset' ORDER BY data->>'sort_order',id`)},
  async politicalGeometry({bp,bbox,offset=0,excludedIds=[]}){
   const [west,south,east,north]=bbox
   return retryRead(()=>sql`WITH page AS (SELECT e.id, g.ordinality, jsonb_build_object('type','Feature','id',e.id || ':' || g.ordinality,
     'geometry',g.item->'geometry','properties',jsonb_build_object('entityId',e.id,'name',e.name,
     'boundaryType',g.item->>'boundary_type','description',g.item->>'description')) AS feature
    FROM entities e CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(e.data->'geometries')='array' THEN e.data->'geometries' ELSE '[]'::jsonb END) WITH ORDINALITY AS g(item,ordinality)
    WHERE e.id::text <> ALL(string_to_array(${excludedIds.join(',')}::text, ','))
     AND g.item->>'role'='political-boundary' AND g.item->>'coordinate_type'='modern' AND g.item->>'crs'='EPSG:4326'
     AND g.item->>'boundary_type' IN ('control','claim','vassal','reconstruction') AND g.item->'geometry'->>'type' IN ('Polygon','MultiPolygon')
     AND CASE WHEN jsonb_typeof(g.item->'older_bp')='number' AND jsonb_typeof(g.item->'younger_bp')='number'
       THEN (g.item->>'older_bp')::numeric >= ${bp} AND (g.item->>'younger_bp')::numeric <= ${bp} ELSE false END
     AND CASE WHEN jsonb_typeof(g.item->'bbox')='array' THEN jsonb_array_length(g.item->'bbox')=4 ELSE false END
     AND g.item->'bbox'->0 <= to_jsonb(${east}::numeric) AND g.item->'bbox'->2 >= to_jsonb(${west}::numeric)
     AND g.item->'bbox'->1 <= to_jsonb(${north}::numeric) AND g.item->'bbox'->3 >= to_jsonb(${south}::numeric)
     AND pg_column_size(g.item)<=100000 ORDER BY e.id,g.ordinality LIMIT 101 OFFSET ${offset}
    ), sized AS (
      SELECT *, row_number() OVER w AS position, sum(octet_length(feature::text)) OVER w AS bytes
      FROM page WINDOW w AS (ORDER BY id,ordinality ROWS UNBOUNDED PRECEDING)
    )
    SELECT CASE WHEN position<=100 AND bytes<=2500000 THEN feature END AS feature
    FROM sized ORDER BY position`).then(rows=>rows.map(row=>row.feature))
  },
  async spatialGeometry({bp,bbox,iceScenario='optimal',older=bp}){
   // Geometries whose interval overlaps [bp, older]; a single year when no bucket is named.
   const[west,south,east,north]=bbox
   const iceRole=iceExtentRoles[iceScenario]
   return retryRead(()=>sql`SELECT jsonb_build_object('type','Feature','id',e.id || ':' || g.ordinality,
    'geometry',g.item->'geometry','properties',jsonb_build_object('entityId',e.id,'name',e.name,'kind',e.kind,
    'role',CASE WHEN g.item->>'role'=${iceRole} THEN 'ice-extent-area' ELSE g.item->>'role' END,
    'iceScenario',CASE WHEN g.item->>'role'=${iceRole} THEN ${iceScenario}::text END,
    'description',g.item->>'description','older',g.item->'older_bp','younger',g.item->'younger_bp')) AS feature
    FROM entities e CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(e.data->'geometries')='array' THEN e.data->'geometries' ELSE '[]'::jsonb END) WITH ORDINALITY AS g(item,ordinality)
    WHERE g.item->>'role' IN ('migration-route','distribution','cultural-area','language-area','religion-area','model-activity-area',${iceRole})
    AND g.item->>'coordinate_type'='modern' AND g.item->>'crs'='EPSG:4326'
    AND g.item->'geometry'->>'type' IN ('LineString','MultiLineString','Polygon','MultiPolygon')
    AND CASE WHEN jsonb_typeof(g.item->'older_bp')='number' AND jsonb_typeof(g.item->'younger_bp')='number'
      THEN (g.item->>'older_bp')::numeric >= ${bp} AND (g.item->>'younger_bp')::numeric <= ${older} ELSE false END
    AND CASE WHEN jsonb_typeof(g.item->'bbox')='array' THEN jsonb_array_length(g.item->'bbox')=4 ELSE false END
    AND g.item->'bbox'->0 <= to_jsonb(${east}::numeric) AND g.item->'bbox'->2 >= to_jsonb(${west}::numeric)
    AND g.item->'bbox'->1 <= to_jsonb(${north}::numeric) AND g.item->'bbox'->3 >= to_jsonb(${south}::numeric)
    AND CASE WHEN g.item->>'role' IN (${iceRole},'model-activity-area') THEN octet_length(g.item::text) ELSE pg_column_size(g.item) END<=100000
    ORDER BY e.id,g.ordinality LIMIT 101`).then(rows=>rows.map(row=>row.feature))
  },
  // Used only by the read-only publication job. Cliopatria has its own signed-by-hash corpus.
  async publicationGeometry(excludedIds){
   return retryRead(()=>sql`SELECT e.id,e.name,e.kind,g.ordinality,g.item
    FROM entities e CROSS JOIN LATERAL jsonb_array_elements(
      CASE WHEN jsonb_typeof(e.data->'geometries')='array' THEN e.data->'geometries' ELSE '[]'::jsonb END
    ) WITH ORDINALITY AS g(item,ordinality)
    WHERE e.id::text <> ALL(string_to_array(${excludedIds.join(',')}::text, ','))
    AND g.item->>'coordinate_type'='modern' AND g.item->>'crs'='EPSG:4326'
    AND g.item->>'role'<>'location' ORDER BY e.id,g.ordinality`)
  },
  async health(){await retryRead(()=>sql`SELECT 1`);return true},
 }
}
