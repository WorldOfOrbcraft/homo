// Offline checks of the map tools' shared logic: the CSV, KML and GPX written for export read back with Orbcraft's
// /data/points readers to the same records, the reader's own files are read as points, and WGS84 distances match
// GeographicLib's values. Node 24 strips TypeScript types.
import assert from'node:assert/strict'
import{readGpx,readKml,readPointTable}from'@dajiaohuang/orbcraft/data/points'
import{importPoints,placesOnMap,placesToCsv,placesToGpx,placesToKml}from'../shared/placeFiles.ts'
import{formatDistance,geodesicLine,lineLength,measurePath,meanEarthRadius,wgs84}from'../shared/measure.ts'
import{auditCulling,cullingCases}from'@dajiaohuang/orbcraft/overlays'
import{createProjection,projectionChoices}from'../shared/map.ts'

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
console.log('check-tools: ok')
