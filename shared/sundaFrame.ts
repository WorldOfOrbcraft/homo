import type{Camera,ProjectionId,Viewport}from'./map'
export interface SundaFrame{image:ImageBitmap;view:Camera;projection:ProjectionId;width:number;height:number}
export function frameMatches(frame:SundaFrame|undefined,camera:Camera,projection:ProjectionId,size:Viewport):frame is SundaFrame{
 return !!frame&&frame.projection===projection&&frame.width===Math.round(size.width)&&frame.height===Math.round(size.height)&&frame.view.zoom===camera.zoom&&frame.view.center[0]===camera.center[0]&&frame.view.center[1]===camera.center[1]&&(frame.view.bearing??0)===(camera.bearing??0)
}
