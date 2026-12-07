import {
  CONTENT_PACK_FORMAT, ContentPackError, contentPackDigest, coreProfile, deepTimeProfile,
  earthWorld, extendRegistry, humanHistoryProfile, makeRef, serializeContentPack,
  validateContentPack, worldPackFields,
} from '@dajiaohuang/orbcraft/content'

const text = value => ({en: value, zh: value})
const definition = (id, en, zh, extra = {}) => ({id, label: {en, zh}, ...extra})
const profile = {
  id: 'homo-atlas',
  label: {en: 'Homo atlas', zh: '人类图谱'},
  entityTypes: [
    definition('environment', 'Environment', '环境'),
    definition('environmental-series', 'Environmental series', '环境序列'),
    definition('geological-period', 'Geological time unit', '地层时间单位'),
    definition('migration', 'Migration topic', '迁徙专题'),
    definition('environmental-event', 'Environmental event', '环境事件', {extends: 'event-topic'}),
    definition('climate-event', 'Climate event', '气候事件', {extends: 'event-topic'}),
    definition('historical-event', 'Historical event', '历史事件', {extends: 'event-topic'}),
    definition('religious-event', 'Religious event', '宗教事件', {extends: 'event-topic'}),
    definition('admixture', 'Admixture event', '基因混合事件', {extends: 'event-topic'}),
    definition('language-family', 'Language family', '语系'),
    definition('haplogroup-survey', 'Modern haplogroup survey', '现代单倍群调查', {attributes: {
      system: {kind: 'enum', values: ['Y-DNA', 'mtDNA'], required: true},
      sampleSize: {kind: 'number', min: 1, required: true}, coverage: {kind: 'string', required: true},
      method: {kind: 'string', required: true}, frequencies: {kind: 'list', unit: '%', required: true},
    }}),
    definition('research-dossier', 'Research dossier', '专题阅读', {extends: 'work'}),
  ],
  relationTypes: [
    definition('sample-found-at', 'Sample found at', '样本发现于', {from: ['ancient-sample'], to: ['place']}),
    definition('documented-at', 'Documented at', '材料见证于'),
    definition('classified-in-language-family', 'Classified in language family', '所属语系'),
    definition('related-reading', 'Related reading', '相关阅读'),
    definition('tradition-of', 'Tradition of', '传统所属'),
    definition('possible-association', 'Possible association', '可能关联'),
    definition('concerns', 'Concerns', '涉及'),
    definition('concerns-taxon', 'Concerns taxon', '涉及分类群'),
    definition('paratype-of', 'Paratype of', '副模标本所属'),
    definition('proposed-holotype-of', 'Proposed holotype of', '拟议正模标本所属'),
    definition('capital-of', 'Capital of', '都城所属'),
    definition('winter-capital-of', 'Winter capital of', '冬都所属'),
    definition('royal-center-of', 'Royal center of', '王室中心所属'),
    definition('occurs-at', 'Occurs at', '发生于'),
    definition('models-regional-extent', 'Models regional extent', '重建区域范围'),
    definition('represented-by', 'Represented by', '由其代表'),
    definition('assigned-to', 'Assigned to', '归入'),
    definition('affinity-to', 'Affinity to', '亲缘相关'),
    definition('mt-haplogroup-affinity', 'Mitochondrial haplogroup affinity', '线粒体谱系亲缘', {from: ['ancient-sample'], to: ['haplogroup']}),
  ],
}

const earth = earthWorld({id: 'homo', profiles: [coreProfile, deepTimeProfile, humanHistoryProfile]})
export const homoWorld = {...earth, registry: extendRegistry(earth.registry, profile)}
const ref = (kind, id) => makeRef('homo', kind, id)
const entityType = kind => kind === 'site' ? 'archaeological-site' : kind

function timeOf(record, basis = 'editorial-window') {
  const {older, younger} = record
  if (older == null && younger == null) return undefined
  return {older: older ?? younger, younger: younger ?? older, basis,
    ...(older == null ? {openOlder: true} : {}), ...(younger == null ? {openYounger: true} : {})}
}

function relationType(relation, from, to) {
  if (relation.type === 'associated_with') return 'related-to'
  if (relation.type === 'found-at' && from.kind === 'ancient-sample') return 'sample-found-at'
  if (['assigned-to', 'mt-haplogroup-assignment', 'y-haplogroup-assignment'].includes(relation.type) && from.kind === 'ancient-sample' && to.kind === 'haplogroup') return 'carries'
  return relation.type
}

export function makeWorldPack(catalogue, {dispersalsOnly = false} = {}) {
  const all = new Map(catalogue.entities.map(entity => [entity.id, entity]))
  const selected = new Set(dispersalsOnly ? catalogue.entities.filter(entity => entity.kind === 'migration').map(entity => entity.id) : all.keys())
  if (dispersalsOnly) {
    for (const relation of catalogue.relations) {
      if (all.get(relation.from)?.kind === 'migration') selected.add(relation.to)
      if (all.get(relation.to)?.kind === 'migration') selected.add(relation.from)
    }
    for (const entity of catalogue.entities) if (entity.dispersal) selected.add(entity.dispersal.subjectId)
  }
  const claims = []
  const usedSources = new Set()
  const sources = new Map(catalogue.sources.map(source => [source.id, source]))
  function addClaim(id, subject, statement, sourceIds, locator) {
    const links = [...new Set(sourceIds)].filter(sourceId => sources.has(sourceId)).map(sourceId => {
      usedSources.add(sourceId)
      return {sourceId, relation: locator ? 'supports' : 'contextualizes', ...(locator ? {pages: locator} : {})}
    })
    if (!links.length) return undefined
    claims.push({id, subject, statement: text(statement), nature: 'scientific', confidence: 'medium', links})
    return id
  }
  const refOf = entity => ref(entityType(entity.kind), entity.id)
  const refsById = new Map([...selected].filter(id => all.has(id)).map(id => [id, refOf(all.get(id))]))
  const samplesByAncestry = new Map()
  for (const relation of catalogue.relations) {
    if (relation.type !== 'represented-by' || all.get(relation.from)?.kind !== 'ancestry' || all.get(relation.to)?.kind !== 'ancient-sample') continue
    const sample = refsById.get(relation.to)
    if (!sample) continue
    const samples = samplesByAncestry.get(relation.from) ?? []
    samples.push(sample)
    samplesByAncestry.set(relation.from, samples)
  }
  const events = [], dispersals = []
  const entities = catalogue.entities.filter(entity => selected.has(entity.id)).map(entity => {
    const subject = refOf(entity)
    const type = entityType(entity.kind)
    const when = timeOf(entity, entity.event?.basis ?? entity.ancientSample?.ageBasis ?? entity.haplogroup?.tmrca?.basis)
    const claimId = addClaim(entity.id + '-bibliography', subject, `资料来源 · ${entity.name}`, entity.sourceIds)
    const attributes = {}
    if (type === 'taxon') attributes.scientificName = entity.scientificName
    if (entity.haplogroup) {
      attributes.system = entity.haplogroup.marker === 'Y' ? 'Y-DNA' : 'mtDNA'
      attributes.treeVersion = entity.haplogroup.treeVersion
      attributes.parent = refsById.get(entity.haplogroup.parentId)
    }
    if (entity.haplogroupSurvey) {
      const {marker, sampleSize, coverage, method, frequencies} = entity.haplogroupSurvey
      Object.assign(attributes, {system: marker === 'Y' ? 'Y-DNA' : 'mtDNA', sampleSize, coverage, method,
        frequencies: frequencies.map(({haplogroup, percent}) => [haplogroup, percent])})
    }
    if (entity.ancientSample?.siteId) attributes.site = refsById.get(entity.ancientSample.siteId)
    if (entity.ancestry) {
      attributes.method = entity.ancestry.method
      attributes.definingSamples = samplesByAncestry.get(entity.id)
    }
    if (entity.event && when && !dispersalsOnly) {
      const measures = entity.event.measures.flatMap(({scope, method, sourceId, locator, ...measure}, index) => {
        const located = addClaim(`${entity.id}-measure-${index}`, subject, measure.metric, [sourceId], locator)
        return located ? [{...measure, scope: text(scope), method: text(method), claimId: located}] : []
      })
      events.push({id: entity.id, ref: subject, kind: entity.event.kind, title: text(entity.name), time: when,
        regions: entity.regions, measures, claims: claimId ? [claimId] : []})
    }
    if (entity.dispersal?.legs.length) {
      const legs = entity.dispersal.legs.flatMap(({sourceId, locator, ...leg}) => {
        const located = addClaim(`${entity.id}-leg-${leg.id}`, subject, `扩散段 · ${entity.name}`, [sourceId], locator)
        return located ? [{...leg, claims: [located]}] : []
      })
      const dispersalSubject = refsById.get(entity.dispersal.subjectId) ?? ref(entity.dispersal.subjectKind, entity.dispersal.subjectId)
      if (legs.length) dispersals.push({id: entity.id, ref: subject, title: text(entity.name), subject: dispersalSubject,
        subjectKind: entity.dispersal.subjectKind, legs, claims: claimId ? [claimId] : []})
    }
    const datings = entity.dateNote && when ? [{id: entity.id + '-dating', label: text(entity.dateNote), time: when,
      preferred: true, claims: claimId ? [claimId] : []}] : undefined
    return {id: entity.id, ref: subject, type, name: {en: entity.scientificName || entity.name, zh: entity.name},
      summary: text(entity.summary), time: when, datings,
      regions: entity.regions, attributes, claims: claimId ? [claimId] : [], places: entity.places.map(place => ({
        kind: 'place', frame: 'earth', position: [place.lon, place.lat], label: text(place.label), time: timeOf(place),
      }))}
  })
  const relations = catalogue.relations.flatMap(relation => {
    if (!refsById.has(relation.from) || !refsById.has(relation.to)) return []
    return [{id: relation.id, type: relationType(relation, all.get(relation.from), all.get(relation.to)),
      from: refsById.get(relation.from), to: refsById.get(relation.to),
      explanation: text(relation.explanation), time: timeOf(relation), claims: []}]
  })
  return {...worldPackFields(homoWorld), format: CONTENT_PACK_FORMAT, id: dispersalsOnly ? 'hominin-dispersals' : 'homo',
    version: catalogue.revision, producer: 'Homo', generatedAt: catalogue.updatedAt, entities, relations, events, dispersals,
    sources: [...usedSources].map(id => sources.get(id)), claims}
}

export async function worldPackResponse(catalogue, options) {
  const pack = makeWorldPack(catalogue, options)
  const problems = validateContentPack(pack, {world: homoWorld})
  if (problems.length) throw new ContentPackError(problems)
  return {body: Buffer.from(serializeContentPack(pack)), digest: await contentPackDigest(pack)}
}
