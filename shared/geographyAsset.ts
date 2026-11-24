export function revisionUrl(path:string,updatedAt?:string){return updatedAt?path+(path.includes('?')?'&':'?')+'revision='+encodeURIComponent(updatedAt):path}
export function geographyAsset(base:string,file:string,updatedAt?:string){
 const path=base.replace(/\/$/,'')+'/'+file
 return revisionUrl(path,updatedAt)
}
