export { saveBlob } from '@/helpers/saveBlob'
import type { DeliveryStayReview } from './deliveryTrackingIncidentsApi'
import { BaseApi } from './baseApi'
import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { useAuthStore } from '@/store/auth'

export type Rule = { writtenFirst?:boolean; code: string; text: string; page: number }
export type Fact = { id:string; day:string|null; story:string; incidentId?:number; articles:string[]; observation?:string; stayContext?:DeliveryStayReview|null }
export type Attachment = {id:string; factId:string; name:string; mime:string; size:number}
export type PriorCommunication = {day:string;articles:string[];deliveredAt:string;warning:boolean}
export type RecordData = {
  draftKind?:'warn'|'approve'|null; guidance?:string|null
  id:string; userId:number; employee:string; branchId:number; branch:string; state:string; version:number; updatedAt:string
  summary?:string; dueAt?:string; checkDelivery?:boolean
  defenseDays?:number; replacedOpenings?:{id:string;version:number;at:string}[]
  closure?:string; deadline?:string; reviewUntil?:string; responses?:Attachment[]
  publications?:{id:string;kind:string;at:string;version:number;text:string;deliveredAt?:string;vacationUntil?:string;delivery?:{channel:string};outcome?:string;closedAt?:string}[]
  facts:Fact[]; files:Attachment[]; history:{kind:string;actor:number;at:string;version:number;text?:string}[]
}
export type Context = {people:{id:number;name:string}[]; rules:Rule[]; signer:boolean; branchId:number; regulation:string}
export type PortalRecord = Pick<RecordData,'guidance'|'employee'|'branch'|'version'|'closure'|'defenseDays'|'deadline'|'reviewUntil'|'facts'|'files'|'responses'> & {
  status:string; receiptFor?:string|null; employer:string;regulation:string;docs:{id:string;kind:string;at:string;version:number;deliveredAt?:string}[]
}
export type Assessment = {mode:string;message?:string;items:{code:string;reason:string;question:string}[]}
export type Source = {existing?:string; userId:number;branchId:number;day:string;story:string;context:string;stayContext?:DeliveryStayReview}
export const disciplinaryLabels:Record<string,string>={draft:'Borrador privado',amending:'Añadir pruebas',approved:'Por entregar',waiting:'Descargos',decided:'Comunicar decisión',review:'Impugnación abierta',appealed:'Resolver impugnación',resolved:'Comunicar resolución',closed:'Cerrado'}
export const root='/disciplinary-cases'
export const discipline=new BaseApi()
export const useDisciplineAccess=defineStore('discipline-access',()=>{
  const auth=useAuthStore()
  const staff=ref(false),enabled=ref(false)
  watch(()=>[auth.user?.id,auth.userRole],(_,__,cleanup)=>{
    staff.value=enabled.value=false
    if(!auth.user||!['Admin','Superadmin'].includes(auth.userRole||''))return
    const abort=new AbortController()
    cleanup(()=>abort.abort())
    discipline.get<{enabled:boolean;staff:boolean}>(root+'/access',{signal:abort.signal}).then(result=>{
      if(!abort.signal.aborted){staff.value=result.staff;enabled.value=result.enabled}
    }).catch(()=>{})
  },{immediate:true})
  return {staff,enabled}
})
