import type { AgeInterval, DispersalLeg, DispersalSubjectKind, EventKind, Measure, PlaceRef } from '@dajiaohuang/orbcraft/content'

export const kinds = ['taxon', 'environment', 'migration', 'culture', 'population', 'site', 'specimen', 'language', 'ethnicity','geological-period','climate-event','environmental-event','environmental-series','historical-event','haplogroup','haplogroup-survey','ancestry','ancient-sample','admixture'] as const
export type Kind = typeof kinds[number]
export interface HaplogroupRecord {
  marker: 'Y' | 'mtDNA'; treeVersion: string; parentId?: string;
  tmrca?: AgeInterval; formed?: AgeInterval;
}
export interface AncestryRecord { samples: string[]; method: string }
export interface AncientSampleRecord { ageBasis: AgeInterval['basis']; siteId?: string; yDNA?: string; mtDNA?: string }
export interface HaplogroupSurvey {
  marker: 'Y' | 'mtDNA'; sampleSize: number; coverage: string; method: string;
  frequencies: {haplogroup: string; percent: number}[];
}
export interface EventMeasure extends Omit<Measure,'claimId'|'scope'|'method'> {
  scope: string; method: string; sourceId: string; locator: string;
}
export interface AtlasEvent { kind: EventKind; basis: AgeInterval['basis']; measures: EventMeasure[] }
export interface MigrationLeg extends Omit<DispersalLeg,'claims'|'from'|'to'|'frame'> {
  from: PlaceRef; to: PlaceRef; frame: 'present-day'; sourceId: string; locator: string;
}
export interface MigrationDispersal { subjectId: string; subjectKind: DispersalSubjectKind; legs: MigrationLeg[] }
export interface Source { id: string; title: string; url: string; publisher: string; accessed: string; locator: string; citation?:string }
export interface Place { label: string; lat: number; lon: number; coordinateType: 'modern'; sourceIds: string[]; older: number|null; younger: number|null; dated:boolean;dateNote:string; locationNote?: string }
export interface Entity {
  id: string; kind: Kind; name: string; scientificName?: string; summary: string;
  older: number|null; younger: number|null; dateNote: string; regions: string[]; aliases?: string[];
  sourceIds: string[]; body:string; places: Place[]; series?:EnvironmentalSeries[];updatedAt?:string;
  haplogroup?: HaplogroupRecord; haplogroupSurvey?: HaplogroupSurvey; ancestry?: AncestryRecord; ancientSample?: AncientSampleRecord;
  event?: AtlasEvent;
  dispersal?: MigrationDispersal;
}
export interface Article {entity:Entity;sources:Source[];revision:string}
export interface EnvironmentalSeries {name:string;unit:string;time_unit?:string;reference_level?:string;method?:string;points:[number,number][];uncertainty?:[number,number,number][]}
export interface Relation { id: string; from: string; to: string; type: string; explanation: string; older: number|null; younger: number|null; sourceIds: string[] }
export interface Category { id: string; label: string; kinds: Kind[]; color: string }
export interface Catalogue { version: number; timeBasis: string; sources: Source[]; entities: Entity[]; relations: Relation[]; categories: Category[]; revision: number|string; updatedAt: string }
