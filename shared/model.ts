export const kinds = ['taxon', 'environment', 'migration', 'culture', 'population', 'site', 'language', 'ethnicity'] as const
export type Kind = typeof kinds[number]
export interface Source { id: string; title: string; url: string; publisher: string; accessed: string; locator: string }
export interface Claim { id: string; text: string; sourceIds: string[] }
export interface Place { label: string; lat: number; lon: number; coordinateType: 'modern'; sourceIds: string[]; older: number; younger: number }
export interface Entity {
  id: string; kind: Kind; name: string; scientificName?: string; summary: string;
  older: number; younger: number; dateNote: string; regions: string[];
  sourceIds: string[]; claims: Claim[]; places: Place[];
}
export interface Relation { id: string; from: string; to: string; type: string; explanation: string; sourceIds: string[] }
export interface Category { id: string; label: string; kinds: Kind[]; color: string }
export interface Catalogue { version: number; timeBasis: string; sources: Source[]; entities: Entity[]; relations: Relation[]; categories: Category[]; revision: number; updatedAt: string }
