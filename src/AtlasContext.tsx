// Direct entries into the regional paleo atlas for the selected site and the map centre, when one of the
// atlas regions (shelf windows, dated palaeolake stages) covers that place at the map age. The atlas opens
// as a separate comparison: the map, its age, sites, routes and Homo's own coastlines stay as they are.
import type {LonLat} from '@dajiaohuang/orbcraft'
import {PaleoButton} from '@dajiaohuang/orbcraft/react/map-ui'
import {chooseAtlasRegions} from '@dajiaohuang/orbcraft/paleo/navigation'
import type {PaleoExplorerOptions} from '@dajiaohuang/orbcraft/paleo/explorer'

interface Props {
  age:number
  center:LonLat
  /** Places of the selected record shown at this age, most relevant first. */
  selected:{position:LonLat;name:string}[]
  baseUrl:string
  worker:PaleoExplorerOptions['worker']
}

export function AtlasContext({age,center,selected,baseUrl,worker}:Props){
  const queries=[...selected.map(place=>({position:place.position,yearsBP:age})),{position:center,yearsBP:age}]
  const entries=chooseAtlasRegions(queries,{limit:2})
  if(!entries.length)return null
  return <>
    <div className="tools-row">
      {entries.map(entry=>{
        const near=entry.query<selected.length?selected[entry.query].name:'视图中心'
        // `stage` names a lake stage; the explorer opens its default stage until it reads this option.
        return <PaleoButton key={entry.series+'/'+(entry.region??'')} lang="zh" {...entry.open} baseUrl={baseUrl} worker={worker}
          initialNotice={entry.fit === 'nearest' ? entry.notice.zh : undefined} title={`${near}：${entry.detail.zh}`}>{entry.label.zh}</PaleoButton>
      })}
    </div>
    <p className="tools-note">{entries.map(entry=>(entry.query<selected.length?'所选地点':'视图中心')+'：'+entry.notice.zh).join('；')}。区域为图集覆盖范围，不表示地点在古岸线上。</p>
  </>
}
