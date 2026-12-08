import type{Geometry}from'geojson'
export type IceScenario='optimal'|'min'|'max'
export const iceExtentRoles:Readonly<Record<IceScenario,string>>
export function isIceScenario(value:unknown):value is IceScenario
export const spatialRoles:readonly string[]
export interface PositionMessages{line:string;position:string;unclosed:string;tooLarge?:string}
export function collectPositions(coords:unknown,points:[number,number][],options:{minimum:number;closed?:boolean;maximumPoints?:number;messages:PositionMessages}):void
export function positionsBbox(points:readonly [number,number][]):[number,number,number,number]
export function bboxMatches(bbox:readonly number[],declared:unknown):boolean
export function validateSpatialGeometry(geometry:Geometry):[number,number,number,number]
export function validateSpatialItem<T>(item:T):T
export function spatialWindow(bp:number):{younger:number;older:number}
export function validAt(older:unknown,younger:unknown,bp:number):boolean
