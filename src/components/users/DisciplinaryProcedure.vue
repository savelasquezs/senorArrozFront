<template>
  <section class="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
    <h3 class="text-lg font-bold">Actuaciones</h3>
    <p v-if="item.state==='waiting'||['review','appealed'].includes(item.state)" class="rounded-md bg-amber-50 p-2">
      {{item.state==='waiting'?'Descargos':'Impugnación'}} · {{limit?date(limit):'Inicio pendiente de confirmar'}}
    </p>
    <div v-for="doc in item.publications" :key="doc.id" class="flex flex-wrap items-center gap-2">
      <button @click="emit('download','documents/'+doc.id,doc.kind+'.pdf')">{{names[doc.kind]}} · v{{doc.version}}</button>
      <small>{{date(doc.at)}} {{doc.deliveredAt?' · Entregado '+date(doc.deliveredAt):''}}</small>
    </div>
    <button v-for="file in item.responses" :key="file.id" @click="emit('download','files/'+file.id,file.name)">{{file.name}}</button>
    <fieldset v-if="signer&&item.state!=='closed'" :disabled="pending||disabled" class="space-y-3">
      <label class="block">Siguiente acción
        <select v-model="action" class="ml-1"><option value="">Elige una acción</option>
          <option v-for="a in actions[item.state]" :key="a" :value="a">{{actionsText[a]}}</option>
        </select>
      </label>
      <template v-if="action">
        <p v-if="action==='approve'">El PDF y los anexos quedarán fijos. La aprobación no envía avisos.</p>
        <label v-if="action==='deliver'" class="block">Fecha y hora de entrega efectiva
          <input type="datetime-local" v-model="at" />
        </label>
        <label v-if="action==='deadline'||action==='deliver'&&item.state!=='resolved'" class="block">
          {{item.state==='decided'?'Impugnación hasta':'Descargos hasta'}} (hora de Colombia)
          <input type="datetime-local" v-model="until" />
          <p v-if="action==='deliver' && item.state==='approved'" class="text-sm">Si el inicio está pendiente, deja el plazo vacío. Confirma festivos, descansos y acceso a todos los anexos.</p>
        </label>
        <template v-if="action==='decide'">
          <label v-for="(f,i) in item.facts" :key="f.id" class="block">Hecho {{i+1}} · Pruebas, respuesta y conclusión
            <textarea v-model="findings[i]" class="block w-full" rows="3" maxlength="2000" />
          </label>
          <label class="block">Cómo impugnar, ante quién y en qué término
            <textarea v-model="review" class="block w-full" rows="2" maxlength="1200" />
          </label>
        </template>
        <label class="block">{{prompt[action]||'Fundamento y resultado'}}
          <textarea v-model="text" class="block w-full" rows="3" maxlength="12000" />
        </label>
        <label v-if="['response','appeal','verbal'].includes(action)" class="block">Adjuntar prueba por separado
          <input type="file" accept=".jpg,.jpeg,.png,.pdf" @change="attach" />
        </label>
        <label class="block"><input v-model="confirmed" type="checkbox" /> {{action==='deliver'?'Confirmo la recepción efectiva del documento y sus anexos, y revisé el plazo.':'Revisé los soportes, el contenido y las condiciones de esta actuación.'}}</label>
        <button class="primary" :disabled="!confirmed" @click="advance">{{pending?'Registrando…':actionsText[action]}}</button>
      </template>
    </fieldset>
    <div role="alert" v-if="error" class="text-red-800">{{error}}</div>
  </section>
</template>
<script setup lang="ts">
import {computed,ref,watch} from 'vue'
import {discipline,root,type RecordData} from '@/services/MainAPI/discipline'
import {validateLeaveFile} from '@/types/employeeLeave'
const props=defineProps<{item:RecordData;signer:boolean;disabled:boolean}>()
const emit=defineEmits<{update:[item:RecordData];download:[path:string,name:string]}>()
const actions:Record<string,string[]>={draft:['approve','archive'],amending:['approve'],approved:['deliver','amend'],waiting:['response','requestVerbal','verbal','deadline','amend','decide'],decided:['deliver'],review:['appeal','close'],appealed:['appeal','resolve'],resolved:['deliver']}
const actionsText:Record<string,string>={approve:'Aprobar apertura',archive:'Archivar borrador',amend:'Preparar nuevo traslado',deliver:'Registrar entrega personal',deadline:'Fijar o ampliar plazo',requestVerbal:'Solicitar diligencia verbal',verbal:'Registrar acta verbal',response:'Registrar descargos',decide:'Emitir decisión',appeal:'Registrar impugnación',resolve:'Resolver impugnación',close:'Cerrar expediente'}
const names:Record<string,string>={approve:'Apertura',response:'Acuse de descargos',verbal:'Acta',requestVerbal:'Solicitud de diligencia',decide:'Decisión',appeal:'Impugnación',resolve:'Resolución',receipt:'Constancia',deadline:'Plazo'}
const prompt:Record<string,string>={approve:'Aclaración para el trabajador (opcional)',deliver:'Quién recibió y cómo quedó constancia',response:'Versión del trabajador',verbal:'Transcripción completa de los descargos',decide:'Decisión motivada, medida o archivo',appeal:'Motivos y pruebas de la impugnación'}
const action=ref(''),at=ref(''),until=ref(''),text=ref(''),review=ref(''),findings=ref<string[]>([]),confirmed=ref(false),pending=ref(false),error=ref('')
const limit=computed(()=>props.item.state==='waiting'?props.item.deadline:props.item.reviewUntil)
const date=(s:string)=>new Date(s).toLocaleString('es-CO',{timeZone:'America/Bogota'})
const utc=(s:string)=>s?new Date(s+'-05:00').toISOString():null
watch(action,()=>{at.value=until.value=text.value=review.value=error.value='';confirmed.value=false;findings.value=props.item.facts.map(()=>'')})
watch(()=>props.item.id,()=>{action.value=''})
async function request(path:string,input:unknown,upload=false){
  if(pending.value||props.disabled)return
  pending.value=true;error.value=''
  try{
    const item=await discipline.post<RecordData>(root+'/'+props.item.id+path,input,{timeout:90000})
    if(item.id!==props.item.id)return
    emit('update',item)
    if(!upload)action.value=''
  }catch(e){error.value=(e as Error).message}
  finally{pending.value=false}
}
function advance(){
  void request('/actions',{version:props.item.version,action:action.value,text:text.value,at:utc(at.value),until:utc(until.value),review:review.value,findings:findings.value,confirmed:confirmed.value})
}
function attach(e:Event){
  const input=e.target as HTMLInputElement,file=input.files?.[0];input.value=''
  if(!file)return
  try{validateLeaveFile(file)}catch(e){error.value=(e as Error).message;return}
  const data=new FormData();data.set('file',file);data.set('version',String(props.item.version))
  void request('/responses/files',data,true)
}
</script>
