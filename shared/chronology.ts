// Two time scales for the timeline's band strip and the migration overview: the Quaternary part of the ICS
// chronostratigraphic chart and the marine isotope stages of the LR04 benthic stack. Both are shown as scales of their own,
// never merged: a stage of one is not an interval of the other. Ages are years before present and approximate; the page's
// own clock counts years before 1950, and the difference (a few decades) is far below the stage boundaries' precision.
import {indexChronoScale,checkChronoScale,type ChronoScale,type ChronoUnit} from '@dajiaohuang/orbcraft/content'

export type BandScale='ics'|'mis'

const names=(zh:string,en:string)=>({zh,en})

/**
 * ICS International Chronostratigraphic Chart (v2024/12, https://stratigraphy.org/chart): the Neogene stages from the
 * Messinian, the Pliocene, Pleistocene and Holocene. The Late Pleistocene ("Tarantian") is the informal name of the stage
 * that has no ratified name; Holocene stages are those ratified in 2018 (Walker et al.).
 */
const ics:ChronoUnit[]=[
 {id:'neogene',parent:null,rank:'period',name:names('新近纪','Neogene'),older:23_030_000,younger:2_580_000},
 {id:'quaternary',parent:null,rank:'period',name:names('第四纪','Quaternary'),older:2_580_000,younger:0},
 {id:'miocene',parent:'neogene',rank:'epoch',name:names('中新世','Miocene'),older:23_030_000,younger:5_333_000},
 {id:'pliocene',parent:'neogene',rank:'epoch',name:names('上新世','Pliocene'),older:5_333_000,younger:2_580_000},
 {id:'pleistocene',parent:'quaternary',rank:'epoch',name:names('更新世','Pleistocene'),older:2_580_000,younger:11_700},
 {id:'holocene',parent:'quaternary',rank:'epoch',name:names('全新世','Holocene'),older:11_700,younger:0},
 {id:'messinian',parent:'miocene',rank:'age',name:names('墨西拿期','Messinian'),older:7_246_000,younger:5_333_000},
 {id:'zanclean',parent:'pliocene',rank:'age',name:names('赞克尔期','Zanclean'),older:5_333_000,younger:3_600_000},
 {id:'piacenzian',parent:'pliocene',rank:'age',name:names('皮亚琴察期','Piacenzian'),older:3_600_000,younger:2_580_000},
 {id:'gelasian',parent:'pleistocene',rank:'age',name:names('杰拉期','Gelasian'),older:2_580_000,younger:1_800_000},
 {id:'calabrian',parent:'pleistocene',rank:'age',name:names('卡拉布里期','Calabrian'),older:1_800_000,younger:774_000},
 {id:'chibanian',parent:'pleistocene',rank:'age',name:names('千叶期','Chibanian'),older:774_000,younger:129_000},
 {id:'late-pleistocene',parent:'pleistocene',rank:'age',name:names('晚更新世','Late Pleistocene'),older:129_000,younger:11_700},
 {id:'greenlandian',parent:'holocene',rank:'age',name:names('格陵兰期','Greenlandian'),older:11_700,younger:8_236},
 {id:'northgrippian',parent:'holocene',rank:'age',name:names('诺斯格瑞比期','Northgrippian'),older:8_236,younger:4_200},
 {id:'meghalayan',parent:'holocene',rank:'age',name:names('梅加拉亚期','Meghalayan'),older:4_200,younger:0},
]

// LR04 stage boundaries (Lisiecki & Raymo 2005, Paleoceanography 20, PA1003), thousands of years, rounded.
// Even stages are glacial, odd ones interglacial; the boundaries of a regional record can differ by a few thousand years.
const misBoundaries=[0,14,29,57,71,130,191,243,300,337,374,424,478,533,563,621,676,698,712,787]
const mis:ChronoUnit[]=misBoundaries.slice(0,-1).map((younger,i)=>({
 id:`mis-${i+1}`,parent:null,rank:'age' as const,
 name:names(`MIS ${i+1}`,`MIS ${i+1}`),abbreviation:String(i+1),
 older:misBoundaries[i+1]*1000,younger:younger*1000,
 color:(i+1)%2?'#d9a35c':'#6fa8c8',
}))

export const chronologyScales:Record<BandScale,ChronoScale>={
 ics:{id:'ics-quaternary',version:'2024/12',title:names('国际地层表（第四纪与晚新近纪）','ICS chart: Quaternary and late Neogene'),nature:'chronostratigraphic',source:'International Commission on Stratigraphy, International Chronostratigraphic Chart v2024/12',units:ics},
 mis:{id:'mis-lr04',version:'LR04',title:names('海洋同位素阶段（LR04）','Marine isotope stages (LR04)'),nature:'climatostratigraphic',source:'Lisiecki & Raymo (2005), A Pliocene–Pleistocene stack of 57 globally distributed benthic δ18O records, Paleoceanography 20, PA1003',units:mis},
}
export const bandNotes:Record<BandScale,string>={
 ics:'ICS 国际地层表 v2024/12：年龄为距今，近似值；晚更新世是尚无批准名称的阶。',
 mis:'MIS 阶段边界取自 LR04 底栖有孔虫 δ18O 叠加曲线（Lisiecki & Raymo 2005）；奇数为间冰期、偶数为冰期，各地记录的边界可差数千年。',
}
/** Units that tile the line without overlap (the finest rank of each scale), oldest first. */
export function bandUnits(scale:BandScale):ChronoUnit[]{
 const index=indexChronoScale(chronologyScales[scale])
 return (index.byRank.get('age')??[]).slice()
}
export const chronologyIndexes=()=>({ics:indexChronoScale(chronologyScales.ics),mis:indexChronoScale(chronologyScales.mis)})
/** Problems with either scale (empty when both are sound, including that the tiling units leave no gap). */
export function checkChronology():string[]{
 const problems:string[]=[]
 for(const [key,scale] of Object.entries(chronologyScales) as [BandScale,ChronoScale][]){
  for(const problem of checkChronoScale(scale))problems.push(`${key}: ${problem}`)
  const units=bandUnits(key).filter(unit=>key==='mis'||unit.younger<=7_246_000)
  for(let i=1;i<units.length;i++)if(units[i-1].younger!==units[i].older)problems.push(`${key}: ${units[i-1].id} and ${units[i].id} do not meet`)
 }
 return problems
}
