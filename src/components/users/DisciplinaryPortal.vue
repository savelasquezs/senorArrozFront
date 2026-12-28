<template>
  <section class="space-y-5 rounded-xl border border-slate-200 bg-white p-5">
    <header class="flex flex-wrap items-start justify-between gap-2">
      <div><h1 class="text-xl font-bold">{{warning?'Llamado de atención escrito':'Mi expediente'}}</h1><p>{{data.employee}} · {{data.branch}}</p></div>
      <button @click="emit('close')">Cerrar consulta</button>
    </header>
    <div v-if="warning" class="space-y-1 rounded-lg bg-emerald-50 p-3">
      <b>Qué debes corregir</b><p>{{data.guidance}}</p>
      <p>Este llamado es una orientación sin sanción. Recibirlo no implica aceptar los hechos. Puedes pedir aclaraciones en la sede.</p>
      <p v-if="warning.deliveredAt">Recibido el {{date(warning.deliveredAt)}} (Colombia).</p>
      <p v-else-if="receiptError" role="alert">{{receiptError}} <button :disabled="busy" @click="confirmOpening">Reintentar verificación</button></p>
      <p v-else-if="data.receiptFor" role="status">Verificando el llamado y sus soportes…</p>
    </div>
    <p v-else-if="data.status==='previous'" class="bg-amber-50 p-3">Esta comunicación tiene una versión posterior. Consulta el enlace más reciente o contacta a la sede.</p>
    <p v-else-if="data.status==='resolved'">La resolución de la impugnación está disponible en Documentos.</p>
    <p v-else-if="data.status==='amending'">Se prepara una nueva comunicación. Puedes consultar los documentos ya emitidos y comunicarte con la sede.</p>
    <p v-else-if="data.status==='closed'" class="rounded-lg bg-emerald-50 p-3">
      <b class="block">Expediente cerrado</b>{{data.closure}}
    </p>
    <p v-else class="rounded-lg bg-emerald-50 p-3">
      <span v-if="opened" class="block text-sm">Apertura recibida el {{date(opened)}} (Colombia).</span>
      <span v-if="opened && limit && data.defenseDays" class="block text-sm">Plazo inicial de {{data.defenseDays}} días hábiles.</span>
      <b v-if="limit" class="block mb-1">Plazo hasta el {{date(limit)}} (Colombia).</b>
      <span v-else-if="data.receiptFor" role="status" class="block mb-1">
        <template v-if="!receiptError">Verificando la apertura y sus pruebas…</template>
        <template v-else>
          {{receiptError}}
          <button class="mt-2 block bg-white" :disabled="busy" @click="confirmOpening">Reintentar verificación</button>
        </template>
      </span>
      <span v-else class="block">La sede aún no ha confirmado la fecha límite.</span>
      <template v-if="!appeal && !limit && !data.receiptFor && data.defenseDays">
        Tienes {{data.defenseDays}} días hábiles para responder, contados desde el día hábil siguiente a la entrega completa.
      </template>
      <template v-if="hasStay && !appeal">
        Explica el motivo de la permanencia.
        Si vence el plazo sin respuesta, decidiremos con las pruebas comunicadas. Solo podrá haber sanción si se demuestra una falta.
      </template>
      Puedes presentar tu versión y controvertir las pruebas. Si falta un soporte, comunícalo a la administración de la sede.
    </p>
    <p v-if="error" class="text-red-800" role="alert">{{error}}</p>
    <p v-if="received" class="bg-emerald-50 p-3" role="status">Se registró tu respuesta. Puedes descargar el comprobante en Documentos.</p>
    <h2 class="font-bold">Documentos</h2>
    <div v-for="doc in data.docs" :key="doc.id">
      <button :disabled="busy" @click="download(doc.id,doc.kind+'.pdf')">{{titles[doc.kind]||'Documento'}} · v{{doc.version}} · {{date(doc.at)}}{{doc.deliveredAt?' · Con constancia de entrega':''}}</button>
    </div>
    <div v-for="(f,index) in data.facts" :key="f.id" class="space-y-2 border-t pt-4">
      <h2 class="font-bold">Hecho {{index+1}} · {{f.day}}</h2>
      <p class="whitespace-pre-wrap break-words">{{f.story}}</p>
      <DeliveryStaySummary v-if="f.stayContext" :context="f.stayContext" with-map :open-evidence="index+1===evidenceNumber" />
      <p>RIT {{data.regulation}} · Art. {{f.articles.join(', ')}}</p>
      <p v-if="f.observation">{{f.observation}}</p>
      <button v-if="f.incidentId" :disabled="busy" @click="download(undefined,'seguimiento.json',f.incidentId)">Descargar registro GPS</button>
      <button v-for="a in data.files.filter(a=>a.factId===f.id)" :key="a.id" :disabled="busy" @click="download(a.id,a.name)">{{a.name}}</button>
    </div>
    <div v-if="data.responses?.length" class="space-y-2">
      <h2 class="font-bold">Tus soportes</h2>
      <button v-for="file in data.responses" :key="file.id" :disabled="busy" @click="download(file.id,file.name)">{{file.name}}</button>
    </div>
    <form v-if="canRespond" @submit.prevent="submit" class="space-y-3 border-t pt-4">
      <h2 class="font-bold">{{appeal?'Presentar impugnación':'Responder'}}</h2>
      <label v-if="!appeal" class="block"><input v-model="verbal" type="checkbox" /> Solicitar diligencia verbal</label>
      <label class="block">{{verbal?'Indica cómo podemos coordinar la diligencia':appeal?'Explica qué puntos de la decisión controviertes':'Escribe tu versión de lo ocurrido'}}
        <textarea v-model="text" required maxlength="12000" rows="5" class="mt-2 block w-full rounded-lg border p-3" />
      </label>
      <label class="block">Puedes añadir hasta 5 archivos PDF, JPEG o PNG de hasta 5 MiB cada uno.
        <input ref="picker" class="block max-w-full py-2" type="file" multiple accept=".pdf,.jpg,.jpeg,.png" />
      </label>
      <button class="bg-emerald-800 text-white" :disabled="busy||!text.trim()">{{busy?'Procesando…':appeal?'Enviar impugnación':verbal?'Solicitar diligencia':'Presentar descargos'}}</button>
    </form>
    <p v-if="!warning" class="text-sm text-slate-600">Si necesitas una copia, asistencia o una diligencia presencial, puedes solicitarla en la administración de la sede.</p>
  </section>
</template>
<script setup lang="ts">
import DeliveryStaySummary from '@/components/delivery/DeliveryStaySummary.vue'
import {computed,onBeforeUnmount,onMounted,ref} from 'vue'
import {saveBlob,type PortalRecord} from '@/services/MainAPI/discipline'
import {validateLeaveFile} from '@/types/employeeLeave'
const props=defineProps<{id:string;session:string;initial:PortalRecord;evidenceNumber?:number}>()
const emit=defineEmits<{close:[]}>()
const data=ref(props.initial),busy=ref(false),error=ref(''),received=ref(false),verbal=ref(false),text=ref(''),picker=ref<HTMLInputElement>()
const hasStay=computed(()=>data.value.facts.some(f=>f.stayContext))
const appeal=computed(()=>['review','appealed','decided'].includes(data.value.status))
const warning=computed(()=>data.value.docs.find(d=>d.kind==='warn'))
const canRespond=computed(()=>!warning.value&&['waiting','approved','review','appealed','decided'].includes(data.value.status))
const opened=computed(()=>appeal.value?undefined:[...data.value.docs].reverse().find(doc=>doc.kind==='approve')?.deliveredAt)
const receiptError=ref('')
const limit=computed(()=>appeal.value?data.value.reviewUntil:data.value.deadline)
const titles:Record<string,string>={warn:'Llamado escrito',approve:'Apertura',response:'Acuse de descargos',verbal:'Acta',requestVerbal:'Solicitud verbal',decide:'Decisión',appeal:'Acuse de impugnación',resolve:'Resolución',receipt:'Constancia',deadline:'Plazo'}
const date=(s:string)=>new Date(s).toLocaleString('es-CO',{timeZone:'America/Bogota',dateStyle:'medium',timeStyle:'short'})
const abort=new AbortController()
function whenVisible(){
  if(document.visibilityState==='hidden')return
  document.removeEventListener('visibilitychange',whenVisible)
  void confirmOpening()
}
onMounted(()=>{
  if(!data.value.receiptFor)return
  if(document.visibilityState==='hidden')document.addEventListener('visibilitychange',whenVisible)
  else whenVisible()
})
onBeforeUnmount(()=>{
  document.removeEventListener('visibilitychange',whenVisible)
  abort.abort()
})
async function confirmOpening(){
  const fileId=data.value.receiptFor
  if(!fileId||busy.value)return
  busy.value=true;receiptError.value=''
  try{
    const response=await send('receipt',JSON.stringify({id:props.id,session:props.session,fileId}))
    data.value=await response.json()
  }catch{
    receiptError.value=warning.value?'No pudimos confirmar el recibido. Avisa a la sede si falta algún soporte.':'No pudimos confirmar el recibido y el plazo. Vuelve a intentarlo o avisa a la sede si falta algún soporte.'
  }finally{busy.value=false}
}
async function send(path:string,body:FormData|string){
  const url=(import.meta.env.VITE_API_URL||'http://localhost:8080/api').replace(/\/$/,'')+'/disciplinary-portal/'+path
  const response=await fetch(url,{method:'POST',body,credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal:abort.signal,
    headers:typeof body==='string'?{'Content-Type':'application/json'}:undefined})
  if(response.status===401||response.status===404)emit('close')
  if(response.status===400){
    const issue=await response.json().catch(()=>null)
    throw new Error(issue?.message || 'Revisa los datos y el formato de los archivos.')
  }
  if(!response.ok)throw new Error(response.status===409?'El expediente cambió. Conserva tu texto y abre de nuevo el enlace para consultar la versión actual.':'No se pudo completar la operación. Revisa tu conexión o solicita ayuda en la sede.')
  return response
}
async function download(fileId:string|undefined,name:string,source?:number){
  if(busy.value)return
  busy.value=true;error.value=''
  try{const response=await send('download',JSON.stringify({id:props.id,session:props.session,fileId,source}));saveBlob(await response.blob(),name)}
  catch(e){error.value=(e as Error).message}finally{busy.value=false}
}
async function submit(){
  if(busy.value||!text.value.trim())return
  busy.value=true;error.value='';received.value=false
  try{
    const files=Array.from(picker.value?.files??[])
    if(files.length>5)throw new Error('Adjunta hasta cinco soportes.')
    const body=new FormData()
    body.set('id',props.id);body.set('session',props.session);body.set('text',text.value)
    body.set('version',String(data.value.version));body.set('action',appeal.value?'appeal':verbal.value?'requestVerbal':'response')
    for(const file of files){validateLeaveFile(file);body.append('files',file)}
    data.value=await (await send('respond',body)).json()
    text.value='';verbal.value=false;received.value=true
    if(picker.value)picker.value.value=''
  }catch(e){error.value=(e as Error).message}finally{busy.value=false}
}
</script>
<style scoped>
button{padding:.6rem .9rem;border:1px solid #9fbeb7;border-radius:.5rem;cursor:pointer;font-weight:600;overflow-wrap:anywhere;max-width:100%}
button:disabled{opacity:.55}
</style>
