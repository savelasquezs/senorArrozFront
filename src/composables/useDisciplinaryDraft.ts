import {ref,onBeforeUnmount,watch,computed} from 'vue'
import {onBeforeRouteLeave} from 'vue-router'
import {useBranchContextStore} from '@/store/branchContext'
import {validateLeaveFile} from '@/types/employeeLeave'
import {discipline as api,root,saveBlob,type Fact,type RecordData,type Assessment,type Source} from '@/services/MainAPI/discipline'

export function newFact():Fact{return {id:crypto.randomUUID(),day:null,story:'',articles:[]}}
export function useDisciplinaryDraft(){
  const record=ref<RecordData>(),dirty=ref(false),busy=ref(false),error=ref(''),saving=ref(false)
  const answers=ref<Record<string,Assessment>>({}),thinking=ref(''),contextHint=ref('')
  const branch=useBranchContextStore()
  let timer:number|undefined,seq=0,inflight:Promise<boolean>|undefined
  const editable=computed(()=>record.value?.state==='draft')
  const message=(e:unknown)=>e instanceof Error?e.message:'Intenta de nuevo.'
  function change(fact?:Fact){
    if(!editable.value)return
    if(fact){fact.day=fact.day||null;fact.articles=[];delete answers.value[fact.id]}
    dirty.value=true
    seq++
    window.clearTimeout(timer)
    timer=window.setTimeout(()=>void flush(),700)
  }
  async function persist(){
    while(dirty.value&&record.value){
      const item=record.value, rev=seq
      saving.value=true
      try{
        const saved=await api.put<RecordData>(root+'/'+item.id,{userId:item.userId,branchId:item.branchId,version:item.version,facts:JSON.parse(JSON.stringify(item.facts))})
        if(item!==record.value)return false
        if(saved.facts.some(f=>f.incidentId && !item.facts.find(local=>local.id===f.id)?.observation))
          window.dispatchEvent(new Event('delivery-review-saved'))
        item.version=saved.version;item.history=saved.history
        if(rev===seq){
          for(const fact of item.facts){
            const stored=saved.facts.find(f=>f.id===fact.id)
            fact.observation=stored?.observation
            fact.stayContext=stored?.stayContext
          }
          item.branch=saved.branch
          item.defenseDays=saved.defenseDays
          dirty.value=false
        }
        error.value=''
      }catch(e){error.value=message(e);return false}
      finally{saving.value=false}
    }
    return true
  }
  function flush(){
    window.clearTimeout(timer)
    if(!inflight)inflight=persist().finally(()=>{inflight=undefined})
    return inflight
  }
  async function task(fn:()=>Promise<void>){
    if(busy.value)return
    busy.value=true;error.value=''
    try{await fn()}catch(e){error.value=message(e)}finally{busy.value=false}
  }
  async function edit(id:string){
    if(!await flush())return
    record.value=await api.get<RecordData>(root+'/'+id)
    answers.value={};contextHint.value=''
  }
  function start(user:{id:number;name:string},branchId:number){
    record.value={id:crypto.randomUUID(),userId:user.id,employee:user.name,branchId,branch:'',state:'draft',version:0,updatedAt:'',files:[],facts:[newFact()],history:[]}
    answers.value={};error.value=contextHint.value=''
  }
  async function attachIncident(id:number,choose?:(source:Source)=>void){
    const info=await api.get<Source>(root+'/incident/'+id)
    if(info.existing){
      if(record.value)throw new Error('Este incidente ya tiene expediente.')
      return edit(info.existing)
    }
    choose?.(info)
    if(!record.value||info.userId!==record.value.userId||info.branchId!==record.value.branchId)throw new Error('Verifica la persona y la sede del incidente.')
    if(record.value.facts.some(f=>f.incidentId===id))return
    const fact={...newFact(),day:info.day,story:info.story,incidentId:id,stayContext:info.stayContext}
    const first=record.value.facts[0]
    if(first&&!first.story&&!first.day&&!first.articles.length&&!record.value.version)record.value.facts=[fact]
    else record.value.facts.push(fact)
    contextHint.value=info.context
    change()
  }
  async function suggest(f:Fact){
    const text=f.story,rev=seq,caseId=record.value?.id
    thinking.value=f.id
    try{
      const input=f.incidentId ? {story:text,incidentId:f.incidentId} : {story:text}
      const result=await api.post<Assessment>(root+'/suggest',input,{timeout:15000})
      if(caseId===record.value?.id&&rev===seq)answers.value[f.id]=result
    }catch{if(caseId===record.value?.id)error.value='IA no disponible. Usa la búsqueda manual.'}
    finally{thinking.value=''}
  }
  function upload(event:Event,factId:string){
    const input=event.target as HTMLInputElement
    const files=Array.from(input.files??[]);input.value=''
    void task(async()=>{
      files.forEach(validateLeaveFile)
      if(!record.value?.version&&!dirty.value)change()
      if(!await flush())return
      for(const file of files){
        const item=record.value!
        const body=new FormData()
        body.set('file',file);body.set('version',String(item.version));body.set('factId',factId)
        record.value=await api.post<RecordData>(root+'/'+item.id+'/files',body,{headers:{'Content-Type':undefined},timeout:60000})
      }
    })
  }
  async function remove(fileId:string){
    if(!await flush())return
    const item=record.value!
    record.value=await api.delete<RecordData>(root+'/'+item.id+'/files/'+fileId,{params:{version:item.version}})
  }
  async function download(path:string,name:string){
    if(!await flush())return
    saveBlob(await api.get<Blob>(root+'/'+record.value!.id+'/'+path,{responseType:'blob',timeout:60000}),name)
  }
  watch(()=>dirty.value||busy.value,v=>branch.markDirty('discipline',v))
  const guard=(event:BeforeUnloadEvent)=>{if(dirty.value||busy.value){event.preventDefault();event.returnValue=''}}
  window.addEventListener('beforeunload',guard)
  onBeforeRouteLeave(()=>!busy.value&&flush())
  onBeforeUnmount(()=>{window.clearTimeout(timer);window.removeEventListener('beforeunload',guard);branch.markDirty('discipline',false)})
  return {record,dirty,busy,saving,error,editable,answers,thinking,contextHint,task,change,flush,start,edit,attachIncident,suggest,upload,remove,download}
}
