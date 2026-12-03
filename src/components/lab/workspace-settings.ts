"use client"
import { useAccountWorkspace } from "./account-workspace"
import { isWorkspaceMediaUrl } from "@/lib/workspace-media"
import { cleanSkin, DEFAULT_SKIN, type SkinId } from "@/lib/skins"
export type DockShortcut={href:string;label:string}
export function cleanShortcut(value:unknown):DockShortcut|null {
 if(!value||typeof value!=='object')return null
 const item=value as DockShortcut
 if(typeof item.href!=='string'||typeof item.label!=='string'||!item.label.trim())return null
 try{if(!item.href.startsWith('/')&&!/^https?:\/\//i.test(item.href))return null;const url=new URL(item.href,'https://tlc.local');if(!['http:','https:'].includes(url.protocol)||url.username||url.password)return null;return {href:url.origin==='https://tlc.local'?url.pathname+url.search+url.hash:url.href,label:item.label.slice(0,64)}}catch{return null}
}
export type WorkspaceSettings = { profilePhoto?:string; wallpaper?:string; wallpaperFit?:"cover"|"contain"; dockPins?:DockShortcut[]; theme: "light"|"dark"; background: "grid"|"plain"|"dots"|"wallpaper"; color: string; bar: "bottom"|"top"|"left"|"right"; clock: "digital"|"minimal"|"hidden"; skin: SkinId }
// Цвета фона из прежних тем: заменяются новой темой «Мастерская».
const LEGACY_COLORS=['#e4eff5','#c3d3e4','#e6dcf4','#402b47','#262423','#f3efe6','#ece5d2','#f8f4ec','#f4f8fa']
const LEGACY_DARK=['#402b47','#262423']
export const defaults: WorkspaceSettings = {wallpaper:"",wallpaperFit:"cover",theme:"light",background:"grid",color:"#ecdcc1",bar:"bottom",clock:"digital",skin:DEFAULT_SKIN}
function clean(value:unknown):WorkspaceSettings {
 const s=(value&&typeof value==='object'?value:{}) as Partial<WorkspaceSettings>
 return {profilePhoto:isWorkspaceMediaUrl(s.profilePhoto)||(typeof s.profilePhoto==='string'&&s.profilePhoto.length<=150000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(s.profilePhoto))?s.profilePhoto:'',wallpaper:isWorkspaceMediaUrl(s.wallpaper)||(typeof s.wallpaper==='string'&&s.wallpaper.length<=900_000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(s.wallpaper))?s.wallpaper:'',wallpaperFit:s.wallpaperFit==='contain'?'contain':'cover',dockPins:Array.isArray(s.dockPins)?s.dockPins.map(cleanShortcut).filter((p):p is DockShortcut=>p!==null).slice(0,10):[],theme:s.theme==='dark'&&!LEGACY_DARK.includes(String(s.color).toLowerCase())?'dark':'light',background:s.background&&['grid','plain','dots','wallpaper'].includes(s.background)?s.background:'grid',color:typeof s.color==='string'&&/^#[0-9a-f]{6}$/i.test(s.color)&&!LEGACY_COLORS.includes(s.color.toLowerCase())?s.color:defaults.color,bar:s.bar&&['bottom','top','left','right'].includes(s.bar)?s.bar:'bottom',clock:s.clock&&['digital','minimal','hidden'].includes(s.clock)?s.clock:'digital',skin:cleanSkin(s.skin)}
}
export function useWorkspaceSettings(){const store=useAccountWorkspace();return {userId:store.userId,settings:clean(store.values.settings),ready:store.ready,error:store.error,update:(patch:Partial<WorkspaceSettings>)=>store.update('settings',{...clean(store.values.settings),...patch},store.values.settings||{}),
 // Тема сразу уходит в профиль, чтобы ученик увидел её и на другом устройстве.
 save:(patch:Partial<WorkspaceSettings>)=>store.save('settings',{...clean(store.values.settings),...patch},store.values.settings||{})}}
