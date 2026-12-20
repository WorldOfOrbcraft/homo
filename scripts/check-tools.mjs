// Offline checks of the map tools' shared logic: the CSV, KML and GPX written for export read back with Orbcraft's
// /data/points readers to the same records, the reader's own files are read as points, and WGS84 distances match
// GeographicLib's values. Node 24 strips TypeScript types.
import assert from'node:assert/strict'
import{readGpx,readKml,readPointTable}from'@dajiaohuang/orbcraft/data/points'
import{importPoints,placesOnMap,placesToCsv,placesToGpx,placesToKml}from'../shared/placeFiles.ts'
import{formatDistance,geodesicLine,lineLength,measurePath,meanEarthRadius,wgs84}from'../shared/measure.ts'
import{auditCulling,cullingCases}from'@dajiaohuang/orbcraft/overlays'
import{createProjection,projectionChoices}from'../shared/map.ts'
import{bandUnits,checkChronology,chronologyScales}from'../shared/chronology.ts'
import{filterRows,kindCounts,migrationAt,migrationRows,replayPlan,replayStep,unwrapLongitudes}from'../shared/migrations.ts'

const place=(label,lon,lat,older,younger,extra={})=>({label,lon,lat,coordinateType:'modern',sourceIds:[],older,younger,dated:older!==null||younger!==null,dateNote:'',...extra})
const entities=[
 {id:'site-a',kind:'site',name:'洞穴 "A", 北部\n第二行 & <b>',sourceIds:['s1','s2'],dateNote:'测年说明',places:[place('入口',103.4089444444,20.2115277778,164000,131000),place('第二地点',-0.5,51.5,10,0)]},
 {id:'taxon-b',kind:'taxon',name:'Homo erectus',sourceIds:['s2'],dateNote:'',places:[place('Trinil',111.35,-7.37,1000000,700000,{sourceIds:['s1']})]},
 {id:'undated',kind:'site',name:'仅定位',sourceIds:[],dateNote:'',places:[place('某处',179.999,-89.5,null,null)]},
]
const sources=[{id:'s1',title:'Title 1',citation:'Author, A. (2020). "Quoted", with comma. Journal.',url:'https://example.org/a?x=1&y=2'},{id:'s2',title:'Title 2',url:''}]

// Which places are on the map: dated ones inside their window; the undated one only for the selected record.
let rows=placesOnMap(entities,sources,150000,null,'https://homo.test')
assert.deepEqual(rows.map(r=>r.place),['入口'])
assert.deepEqual(rows[0].sources,['Author, A. (2020). "Quoted", with comma. Journal.','Title 2'])
assert.deepEqual(rows[0].sourceUrls,['https://example.org/a?x=1&y=2'])
assert.equal(placesOnMap(entities,sources,5,'undated','https://homo.test').map(r=>r.place).join(),'第二地点,某处')
rows=[...placesOnMap(entities,sources,150000,null,'https://homo.test'),...placesOnMap(entities,sources,800000,null,'https://homo.test'),...placesOnMap(entities,sources,5,'undated','https://homo.test')]
assert.equal(rows.length,4)

// CSV: every field back as written.
const csv=readPointTable(placesToCsv(rows),{numeric:['older_bp','younger_bp']})
assert.equal(csv.features.length,rows.length)
csv.features.forEach((feature,i)=>{const r=rows[i],p=feature.properties
 assert.deepEqual(feature.geometry.coordinates,[r.longitude,r.latitude])
 assert.equal(p.name,r.name);assert.equal(p.id,r.id);assert.equal(p.place,r.place);assert.equal(p.older_bp,r.olderBP);assert.equal(p.younger_bp,r.youngerBP)
 assert.equal(p.sources,r.sources.join(' | '));assert.equal(p.page,r.page);assert.equal(p.dated,String(r.dated))})
// The page asks the writer for a byte-order mark for spreadsheet programs; the reader skips it.
assert.ok(placesToCsv(rows,{bom:true}).startsWith('\uFEFFid,name,'));assert.equal(readPointTable(placesToCsv(rows,{bom:true})).features.length,rows.length)

// KML and GPX: names, positions and the fields kept as ExtendedData or GPX elements.
const kml=readKml(placesToKml(rows,'标题 & <测试>'))
assert.equal(kml.features.length,rows.length)
kml.features.forEach((feature,i)=>{const r=rows[i]
 assert.deepEqual(feature.geometry.coordinates.slice(0,2),[r.longitude,r.latitude]);assert.equal(feature.properties.name,r.name)
 assert.equal(feature.properties.id,r.id);assert.equal(feature.properties.sources,r.sources.join(' | '));assert.equal(feature.properties.older_bp,r.olderBP===null?'':String(r.olderBP))
 assert.ok(feature.properties.description.includes(r.place))})
const gpx=readGpx(placesToGpx(rows,'标题'))
assert.equal(gpx.features.length,rows.length)
gpx.features.forEach((feature,i)=>{const r=rows[i]
 assert.equal(feature.properties.kind,'waypoint');assert.deepEqual(feature.geometry.coordinates.slice(0,2),[r.longitude,r.latitude])
 assert.equal(feature.properties.name,r.name);assert.equal(feature.properties.type,r.kind);assert.equal(feature.properties.src,r.sources.join(' | '))})

// The reader's files: points kept, lines and bad rows counted; names from the usual fields, else the coordinates.
let read=importPoints('lat,lon,name\n10,20,甲\n91,0,坏\n-5.5,-170.25,\n','mine.csv')
assert.deepEqual(read.points,[{name:'甲',position:[20,10]},{name:'5.500°S 170.250°W',position:[-170.25,-5.5]}]);assert.equal(read.skipped,1)
read=importPoints('<gpx version="1.1" xmlns="http://www.topografix.com/GPX/1/1"><wpt lat="1" lon="2"><name>W</name></wpt><trk><trkseg><trkpt lat="0" lon="0"/><trkpt lat="1" lon="1"/></trkseg></trk></gpx>','a.GPX')
assert.deepEqual(read,{points:[{name:'W',position:[2,1]}],skipped:1})
read=importPoints(placesToKml(rows,'t'),'export.kml')
assert.deepEqual(read.points.map(p=>p.name),rows.map(r=>r.name));assert.equal(read.skipped,0)
assert.throws(()=>importPoints('<kml><Document><NetworkLink/></Document></kml>','x.kml'))

// WGS84 geodesics against GeographicLib: a degree of longitude on the equator is a·π/180, and three lines of Karney's
// GeodTest-short.dat (doi:10.5281/zenodo.32156, as sampled in Orbcraft's tests/fixtures/geodesy/geodtest-sample.dat):
// lat1 lon1 azi1 lat2 lon2 s12.
const close=(value,expected,tolerance,what)=>assert.ok(Math.abs(value-expected)<=tolerance,`${what}: ${value} against ${expected}`)
close(measurePath([[0,0],[1,0]]).total,6378137*Math.PI/180,1e-6,'equator degree')
for(const[lat1,lon1,azi1,lat2,lon2,s12]of[
 [36.530042355041,0,176.125875162171,-48.164270779097768864,5.762344694676510456,9398502.0434687],
 [20.370960696417,0,93.400080878512,15.694264687397211245,31.956883909717395269,3417628.3867525],
 [77.084296897721,0,.00116458343,-30.759687988939626293,179.999017929541842876,14848659.1004628],
]){const m=measurePath([[lon1,lat1],[lon2,lat2]]);close(m.total,s12,1e-6,'GeodTest distance');close(m.legs[0].initialBearing,azi1,1e-6,'GeodTest azimuth')}
const path=[[0,0],[10,10],[-170,-20]],measured=measurePath(path)
assert.equal(measured.legs.length,2);close(measured.total,measured.legs[0].distance+measured.legs[1].distance,1e-6,'sum of legs')
// The drawn line follows the geodesics: every sampled position lies on its leg (distances along add up), ends are exact.
const line=geodesicLine(path)
assert.deepEqual(line.coordinates[0],path[0]);assert.deepEqual(line.coordinates.at(-1),path.at(-1))
close(lineLength(line),measured.total,1e-3,'sampled line length')
assert.ok(line.coordinates.length>measured.total/50000)
close(meanEarthRadius,6371008.7714,1e-3,'WGS84 mean radius')
assert.equal(formatDistance(5554539.9),'5,555 km');assert.equal(formatDistance(1234),'1.2 km');assert.equal(formatDistance(850.4),'850 m')
assert.equal(wgs84.inverse([0,0],[0,0]).distance,0)
// The basemap's viewGeometry culls every projection the site offers, at the projection's own precision, the gesture's 2
// and the coasts' 0 (src/AtlasMap.tsx): Orbcraft's cullingState says 'frame' (a registered formula), not 'off'. The
// matrix is the offered projections at three zooms on the phone's viewport; cullingCases adds the view-aware still case and
// the 2 and 0 precisions, and the projection's own precision is checked without a view as before.
for(const id of['mollweide','azimuthal-equal-area','azimuthal-equidistant'])(await import(`@dajiaohuang/orbcraft/projections/${id}`)).register()
const matrix={
 projections:projectionChoices.flatMap(group=>group.options.map(option=>option.id)),
 cameras:[1,3,6].map(zoom=>({longitude:30,latitude:20,zoom})),
 viewports:[{width:390,height:844}],
 precisions:[2,0],
 create:(id,camera,viewport)=>createProjection(id,{center:[camera.latitude,camera.longitude],zoom:camera.zoom},viewport),
}
const ownPrecision=matrix.projections.flatMap(id=>matrix.cameras.map(camera=>({name:`${id} at zoom ${camera.zoom}, own precision`,projection:matrix.create(id,camera,matrix.viewports[0])})))
const cases=[...cullingCases(matrix),...ownPrecision]
assert.equal(cases.length,matrix.projections.length*matrix.cameras.length*4)
const audit=auditCulling(cases)
assert.ok(audit.ok,'culling: '+audit.problems.join('; '))
assert.ok(audit.rows.every(row=>row.state.reason===null),'a culled view gives no reason')
// The two time scales behind the timeline: sound as Orbcraft's chronology check reads them, the tiling units leave no gap, and the
// marine isotope stages alternate and start at the present.
assert.deepEqual(checkChronology(),[])
assert.deepEqual(bandUnits('ics').map(unit=>unit.id),['messinian','zanclean','piacenzian','gelasian','calabrian','chibanian','late-pleistocene','greenlandian','northgrippian','meghalayan'])
assert.equal(bandUnits('ics').at(-1).younger,0)
const stages=bandUnits('mis')
assert.equal(stages.length,19);assert.equal(stages.at(-1).younger,0);assert.equal(stages[0].id,'mis-19')
assert.ok(stages.every((unit,i)=>unit.color===(Number(unit.abbreviation)%2?'#d9a35c':'#6fa8c8')&&(i===0||stages[i-1].younger===unit.older)))
assert.ok(chronologyScales.mis.source.includes('Lisiecki'))

// Migration migrations: the span is the earliest start to the latest end over the legs, the length is the WGS84 length of the stored routes, the
// box of a route over the date line is narrow, and the migrations come oldest first whatever order they arrive in.
const leg=(id,older,younger,coordinates,routeStatus='inferred',mode='overland')=>({id,from:{kind:'place',position:coordinates[0]},to:{kind:'place',position:coordinates.at(-1)},time:{older,younger,basis:'radiometric'},route:{type:'LineString',coordinates},routeStatus,mode,frame:'present-day',claims:[]})
const dispersal=(id,name,subjectKind,legs)=>({id,ref:{},title:{zh:name,en:name},subject:{},subjectKind,legs,claims:[]})
const outOfAfrica=dispersal('out-of-africa','走出非洲','population',[leg('a',70000,60000,[[35,30],[50,28],[70,24]]),leg('b',60000,45000,[[70,24],[100,10]],'schematic','coastal')])
const pacific=dispersal('pacific','太平洋扩散','culture',[leg('c',3300,2800,[[170,-20],[-170,-18]],'evidenced-waypoints','maritime')])
const early=dispersal('erectus','直立人扩散','taxon',[leg('d',2000000,1800000,[[30,0],[45,40]])])
const migrations=migrationRows([pacific,outOfAfrica,early])
assert.deepEqual(migrations.map(row=>row.id),['erectus','out-of-africa','pacific'])
const outRow=migrations[1]
assert.equal(outRow.older,70000);assert.equal(outRow.younger,45000);assert.equal(outRow.legs,2)
assert.deepEqual(outRow.statuses,{inferred:1,schematic:1});assert.deepEqual(outRow.modes.sort(),['coastal','overland'])
const expectedLength=lineLength({type:'LineString',coordinates:[[35,30],[50,28],[70,24]]})+lineLength({type:'LineString',coordinates:[[70,24],[100,10]]})
assert.ok(Math.abs(outRow.lengthM-expectedLength)<1e-6,'length is the stored routes')
const [west,south,east,north]=migrations[2].bbox
assert.ok(east-west<30&&west>=170&&east>=170,`a route over the date line has a narrow box (${west}…${east})`)
assert.ok(south<=-20&&north>=-18&&north<-17)
assert.deepEqual(unwrapLongitudes([[170,0],[-170,0],[-160,0]]).map(point=>point[0]),[170,190,200])
assert.deepEqual(unwrapLongitudes([[-170,0],[170,0]]).map(point=>point[0]),[-170,-190])
assert.deepEqual(kindCounts(migrations).map(item=>item.kind),['culture','population','taxon'])
assert.deepEqual(filterRows(migrations,{kinds:new Set(['population','taxon'])}).map(row=>row.id),['erectus','out-of-africa'])
assert.deepEqual(filterRows(migrations,{activeAt:50000}).map(row=>row.id),['out-of-africa'])
assert.deepEqual(filterRows(migrations,{activeAt:1}).map(row=>row.id),[])

// A record of kind migration with dates but no routes is listed as that (nothing drawn, no box); one without a dated span is left
// out, and a record that has routes is not listed twice.
const withRecords=migrationRows([pacific],[{id:'pacific',name:'太平洋扩散',older:3300,younger:2800},{id:'dated',name:'只有年代',older:8000,younger:7000},{id:'undated',name:'无年代',older:null,younger:null}])
assert.deepEqual(withRecords.map(row=>[row.id,row.routed]),[['dated',false],['pacific',true]])
assert.equal(withRecords[0].bbox,null);assert.equal(withRecords[0].legs,0);assert.equal(withRecords[0].lengthM,0)
assert.equal(migrationAt(withRecords[0],7500).state,'active')

// Where a migration stands: before its start, along it (linear in time), after its end.
assert.deepEqual(migrationAt(outRow,80000),{state:'before',progress:0})
assert.deepEqual(migrationAt(outRow,70000),{state:'active',progress:0})
assert.deepEqual(migrationAt(outRow,57500),{state:'active',progress:.5})
assert.deepEqual(migrationAt(outRow,45000),{state:'active',progress:1})
assert.deepEqual(migrationAt(outRow,40000),{state:'after',progress:1})

// A replay of 12 s on 60 Hz frames takes 12 s of frame time, begins at the migration's start and ends exactly at its end; a long
// stalled frame moves the clock no further than 100 ms of replay.
const plan=replayPlan(outRow,12)
assert.equal(plan.from,70000);assert.equal(plan.to,45000);assert.equal(plan.yearsPerSecond,25000/12)
let age=plan.from,frames=0,ms=0
for(;;){const step=replayStep(age,1000/60,plan);age=step.age;frames++;ms+=1000/60;if(step.done)break}
assert.equal(age,45000);assert.ok(Math.abs(ms-12000)<=1000/60+1e-6,`replay length ${ms} ms`)
assert.equal(replayStep(70000,5000,plan).age,70000-plan.yearsPerSecond*.1)
assert.equal(replayStep(45100,16,plan).done,false);assert.equal(replayStep(45001,200,plan).done,true)
console.log('check-tools: ok')
