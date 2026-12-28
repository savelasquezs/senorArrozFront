<template>
  <section class="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
    <h3 class="text-lg font-bold">Actuaciones</h3>
    <p v-if="item.closure" class="rounded-lg bg-emerald-50 p-3 text-emerald-950">
      <b class="block">Resultado definitivo</b>{{item.closure}}
    </p>
    <p v-if="item.state==='waiting'||['review','appealed'].includes(item.state)" class="rounded-md bg-amber-50 p-2">
      {{item.state==='waiting'?'Descargos':'Impugnación'}} · {{limit?date(limit):'Inicio pendiente de confirmar'}}
    </p>
    <p v-if="!warning && !choosing && item.defenseDays && (['draft','approved','amending'].includes(item.state) || item.state==='waiting' && !limit)" class="text-sm">
      <b>Descargos · {{item.defenseDays}} días hábiles</b> desde el día hábil siguiente a la entrega completa.
    </p>
    <div v-if="!choosing && (item.state==='draft'||item.state==='amending')" class="flex flex-wrap items-center gap-2">
      <button :disabled="disabled||pending" @click="emit('download','pdf',(warning?'llamado':'apertura')+'-borrador-v'+item.version+'.pdf')">Ver borrador de {{warning?'llamado':'apertura'}} · v{{item.version}} (PDF)</button>
      <small>Vista previa sin aprobar ni enviar.</small>
    </div>
    <div v-for="doc in item.publications" :key="doc.id" class="flex flex-wrap items-center gap-2">
      <details v-if="['response','requestVerbal','appeal'].includes(doc.kind)" class="w-full rounded-lg bg-slate-50 p-3">
        <summary>{{doc.kind==='response'?'Leer descargos':names[doc.kind]}} · {{date(doc.at)}}</summary>
        <p class="mt-2 whitespace-pre-wrap break-words">{{doc.text || names[doc.kind]}}</p>
      </details>
      <button @click="emit('download','documents/'+doc.id,doc.kind+'.pdf')">{{names[doc.kind]}} · v{{doc.version}} (PDF)</button>
      <small>{{date(doc.at)}} {{doc.deliveredAt?' · Entregado '+date(doc.deliveredAt):''}}</small>
      <small v-if="doc.vacationUntil">Vacaciones hasta el {{doc.vacationUntil.split('-').reverse().join('/')}}</small>
      <button v-if="doc.delivery || doc.closedAt" @click="emit('download','documents/'+doc.id+'?original=true',doc.kind+'-original.pdf')">Ver original</button>
    </div>
    <details v-if="item.replacedOpenings?.length" class="rounded-lg bg-slate-50 p-3 text-sm">
      <summary class="cursor-pointer font-medium">Historial de aperturas sustituidas</summary>
      <p class="my-2">Estos documentos conservan el plazo anterior. Solo para consulta, no entregar.</p>
      <div v-for="doc in item.replacedOpenings" :key="doc.id" class="flex flex-wrap items-center gap-2">
        <button @click="emit('download','documents/'+doc.id,'apertura-sustituida-v'+doc.version+'-no-entregar.pdf')">Apertura sustituida · v{{doc.version}}</button>
        <small>Sin entregar · {{date(doc.at)}}</small>
      </div>
    </details>
    <button v-for="file in item.responses" :key="file.id" @click="emit('download','files/'+file.id,file.name)">{{file.name}}</button>
    <fieldset v-if="channel && (channel.enabled || channel.notices.length)" :disabled="pending||disabled" class="space-y-2 rounded-lg bg-slate-50 p-3">
      <div class="flex flex-wrap items-center justify-between gap-2"><b>Consulta privada</b><button @click="refresh">Actualizar estado</button></div>
      <div v-for="n in channel.notices" :key="n.id" class="border-t pt-2">
        <p>{{noticeTitle(n)}} · {{date(n.createdAt)}}</p>
        <p v-if="n.revokedAt">Acceso retirado</p>
        <p v-else-if="n.emailStatus" class="text-sm">WhatsApp · {{statuses[n.status]}}<br />Correo · {{mailStatuses[n.emailStatus] || 'Por verificar'}}</p>
        <p v-else>{{statuses[n.status]}}</p>
        <p v-if="n.status==='pdf' && !n.revokedAt && !channel.ending" class="text-sm">Para usar el QR, el domiciliario debe verificar su número en la campana de la app. Si no puede hacerlo, entrega el documento y todas las pruebas en la sede.</p>
        <small v-if="n.accessedAt">Primera consulta con código · {{date(n.accessedAt)}}</small>
        <template v-if="!n.revokedAt">
          <p class="text-sm">Acceso hasta {{date(n.expiresAt)}}</p>
          <details v-if="n.status!=='sending'">
            <summary>Retirar acceso</summary>
            <label>Verifica la entrega antes de renovar y escribe el motivo
              <input v-model="reasons[n.id]" maxlength="500" />
            </label>
            <button :disabled="!reasons[n.id]?.trim()" @click="request('/notices/'+n.id+'/revoke',{version:item.version,reason:reasons[n.id]})">Confirmar retiro</button>
          </details>
        </template>
      </div>
      <template v-if="channel.enabled && !active && !['amending','closed'].includes(item.state)">
        <template v-if="channel.ending">
          <label class="block"><input type="checkbox" v-model="checked" /> Confirmé el canal personal •••• {{channel.ending}}, el acceso a los anexos y el horario de envío.</label>
          <button :disabled="!checked" @click="request('/notices',{version:item.version,confirmed:checked,ending:channel.ending,documentId:channel.documentId})">Enviar aviso privado por WhatsApp</button>
        </template>
        <p v-else>Sin teléfono personal verificado. Puedes registrar la entrega personal.</p>
      </template>
      <p v-if="active?.status==='uncertain'">Envío sin confirmar. Verifica con la persona antes de renovar el acceso.</p>
      <p v-if="warning && item.state==='approved'" class="text-sm">La consulta con código confirma la entrega y cierra el llamado.</p>
      <p v-else-if="item.state==='approved'" class="text-sm">Al abrir la comunicación con código, el portal registra el recibido y calcula el vencimiento si todas las pruebas están disponibles.</p>
      <p v-else-if="item.state==='waiting'" class="text-sm">Para dar más tiempo por vacaciones, elige «Fijar o ampliar plazo».</p>
      <p v-else-if="item.state==='decided'||item.state==='resolved'" class="text-sm">La entrega de esta actuación requiere confirmación.</p>
    </fieldset>
    <fieldset v-if="signer&&item.state!=='closed'" :disabled="pending||disabled" class="space-y-3">
      <label class="block">Siguiente acción
        <select v-model="action" class="ml-1"><option value="">Elige una acción</option>
          <option v-if="active?.accessedAt && actions[item.state]?.includes('deliver')" value="deliverDigital">Confirmar entrega digital</option>
          <option v-if="channel?.correctionDays && item.state==='approved'" value="correctTerm">Corregir plazo antes de entregar</option>
          <option v-for="a in available" :key="a" :value="a">{{actionsText[a]}}</option>
        </select>
      </label>
      <template v-if="action">
        <p v-if="action==='correctTerm'" class="rounded-md bg-amber-50 p-3">El expediente volverá a borrador con {{channel?.correctionDays}} días hábiles. Se conservará la apertura anterior y se desactivará su enlace y QR. No se enviará ningún aviso.</p>
        <p v-if="action==='amend'" class="text-sm">Usa esta opción para añadir una prueba nueva y volver a entregar la apertura con todos sus soportes.</p>
        <p v-if="action==='warn' && !completeWarning" class="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">Completa la fecha, el relato, el numeral aplicable y el soporte de cada hecho. Añade también la orientación.</p>
        <p v-else-if="action==='warn'" class="text-sm">Al emitir, el PDF y sus anexos quedarán fijos.</p>
        <p v-if="action==='approve'">El PDF y los anexos quedarán fijos. Revisa los datos antes de aprobar.</p>
        <div v-if="action==='approve'||action==='deadline'" class="rounded-lg bg-stone-50 p-3">
          <label class="block">Último día de vacaciones (opcional)
            <input type="date" v-model="vacationUntil" class="block mt-1" />
          </label>
          <p class="mt-1 text-sm">Se conservará el acceso y se contarán {{item.defenseDays}} días hábiles después de las vacaciones o de la entrega, lo que ocurra más tarde.</p>
        </div>
        <label v-if="isDelivery" class="block">Fecha y hora de entrega efectiva
          <input type="datetime-local" v-model="at" />
        </label>
        <label v-if="action==='deadline'&&!vacationUntil||isDelivery&&!warning&&item.state!=='resolved'" class="block">
          {{item.state==='decided'?'Impugnación hasta':'Descargos hasta'}} (hora de Colombia)
          <input type="datetime-local" v-model="until" />
          <p v-if="isDelivery && item.state==='approved'" class="text-sm">Si el inicio está pendiente, deja el plazo vacío. Confirma festivos, descansos y acceso a todos los anexos.</p>
        </label>
        <template v-if="action==='decide'">
          <label v-for="(f,i) in item.facts" :key="f.id" class="block">Hecho {{i+1}} · Pruebas, respuesta y conclusión
            <textarea v-model="findings[i]" class="block w-full" rows="3" maxlength="2000" />
          </label>
          <label class="block">Cómo impugnar, ante quién y en qué término
            <textarea v-model="review" class="block w-full" rows="2" maxlength="1200" />
          </label>
        </template>
        <label v-if="needsOutcome" class="block">Resultado de esta decisión
          <select v-model="outcome" class="mt-1 block" required>
            <option value="">Selecciona el resultado y el antecedente</option>
            <option v-for="(label,value) in results" :key="value" :value="value">{{label}}</option>
          </select>
        </label>
        <p v-else-if="closingOutcome" class="rounded-md bg-slate-50 p-2">
          <b>Resultado al cerrar</b> · {{results[closingOutcome]}}
        </p>
        <label v-if="action!=='warn'" class="block">{{action==='deadline'&&vacationUntil?'Aclaración sobre la ampliación (opcional)':prompt[action]||'Fundamento y resultado'}}
          <textarea ref="editor" v-model="text" class="block w-full" :rows="action==='verbal'?8:3" maxlength="12000" />
        </label>
        <button v-if="action==='verbal'" type="button" :disabled="text.length>11972" @click="addExchange">Añadir pregunta y respuesta</button>
        <label v-if="['response','appeal','verbal'].includes(action)" class="block">Adjuntar prueba por separado
          <input type="file" accept=".jpg,.jpeg,.png,.pdf" @change="attach" />
        </label>
        <div v-if="communicate && channel?.notifyBoth" class="rounded-lg bg-slate-50 p-3 text-sm">
          <template v-if="channel.pair">
            <label class="block font-medium"><input type="checkbox" v-model="notify" /> Avisar por WhatsApp y correo</label>
            <p v-if="notify">Se enviará un enlace privado a •••• {{channel.pair.ending}} y {{channel.pair.email}}. Revisa el horario y los datos de contacto. El aviso no acredita la entrega.</p>
            <p v-else>Esta actuación se guardará sin enviar avisos. Deberás comunicarla personalmente.</p>
          </template>
          <p v-else>Revisa el teléfono y el correo personal en la ficha del trabajador. Sin ambos datos válidos, la comunicación será personal.</p>
        </div>
        <p v-if="communicate && !channel && !error" class="text-sm">Comprobando los canales de aviso…</p>
        <label class="block"><input v-model="confirmed" type="checkbox" /> {{action==='warn'?'Revisé la escala del RIT, los soportes y los antecedentes. Confirmo que es una orientación sin sanción.':warning&&isDelivery?'Confirmo la entrega del llamado y todos sus anexos.':action==='correctTerm'?'Confirmo que la apertura no se entregó por ningún medio.':isDelivery?'Confirmo la recepción efectiva del documento y sus anexos, y revisé el plazo.':'Revisé los soportes, el contenido y las condiciones de esta actuación.'}}</label>
        <button class="primary" :disabled="!canAdvance" @click="advance">{{pending?'Registrando…':actionsText[action]+(notifyContact?' y avisar':'')}}</button>
      </template>
    </fieldset>
    <div role="alert" v-if="error" class="text-red-800">{{error}}</div>
  </section>
</template>
<script setup lang="ts">
import {computed,nextTick,ref,watch} from 'vue'
import {discipline,root,type RecordData} from '@/services/MainAPI/discipline'
import {validateLeaveFile} from '@/types/employeeLeave'
const props=defineProps<{item:RecordData;signer:boolean;disabled:boolean;canWarn?:boolean}>()
const emit=defineEmits<{pending:[busy:boolean];update:[item:RecordData];download:[path:string,name:string]}>()
const actions:Record<string,string[]>={draft:['approve','archive'],amending:['approve'],approved:['deliver','amend'],waiting:['response','requestVerbal','verbal','deadline','amend','decide'],decided:['deliver'],review:['appeal','close'],appealed:['appeal','resolve'],resolved:['deliver']}
const actionsText:Record<string,string>={warn:'Emitir llamado escrito',approve:'Aprobar apertura',archive:'Archivar borrador',correctTerm:'Guardar corrección en borrador',amend:'Añadir pruebas y preparar nuevo traslado',deliver:'Registrar entrega personal',deliverDigital:'Confirmar entrega digital',deadline:'Fijar o ampliar plazo',requestVerbal:'Solicitar diligencia verbal',verbal:'Registrar acta verbal',response:'Registrar descargos',decide:'Emitir decisión',appeal:'Registrar impugnación',resolve:'Resolver impugnación',close:'Cerrar expediente'}
const names:Record<string,string>={warn:'Llamado de atención escrito',approve:'Apertura',response:'Acuse de descargos',verbal:'Acta',requestVerbal:'Solicitud de diligencia',decide:'Decisión',appeal:'Impugnación',resolve:'Resolución',receipt:'Constancia',deadline:'Plazo',deliver:'Constancia y plazo',close:'Cierre'}
const prompt:Record<string,string>={correctTerm:'Motivo de la corrección',approve:'Aclaración para el trabajador (opcional)',deliver:'Quién recibió y cómo quedó constancia',deliverDigital:'Cómo se verificó la recepción del documento y de todos sus anexos',response:'Versión del trabajador',verbal:'Transcripción completa de los descargos',decide:'Decisión motivada, medida o archivo',appeal:'Motivos y pruebas de la impugnación'}
const outcome=ref(''),editor=ref<HTMLTextAreaElement>()
const vacationUntil=ref('')
const action=ref(''),at=ref(''),until=ref(''),text=ref(''),review=ref(''),findings=ref<string[]>([]),confirmed=ref(false),pending=ref(false),error=ref('')
type Notice={kind?:string;emailStatus?:string;id:string;documentId:string;status:string;createdAt:string;accessedAt?:string;expiresAt:string;revokedAt?:string}
type Channel={version?:number;enabled:boolean;notifyBoth?:boolean;pair?:{key:string;ending:string;email:string};correctionDays?:number;documentId:string;ending?:string;notices:Notice[]}
const mailStatuses:Record<string,string>={pending:'En cola',processing:'Enviando',sent:'Aceptado por el proveedor',retry:'Reintento pendiente',failed:'Fallido'}
const statuses:Record<string,string>={pdf:'Acceso desde el PDF',pending:'En cola',sending:'Enviando',accepted:'Aceptado por WhatsApp',delivered:'Entregado por WhatsApp',failed:'Fallido',uncertain:'Por verificar'}
const channel=ref<Channel>(),checked=ref(false),reasons=ref<Record<string,string>>({})
function noticeTitle(n:Notice){
  const previous=props.item.replacedOpenings?.find(doc=>doc.id===n.documentId)
  if(previous)return 'Apertura sustituida · v'+previous.version
  return n.kind && names[n.kind] || (n.documentId===channel.value?.documentId?'Documento actual':'Documento anterior')
}
const warning=computed(()=>props.item.state==='draft'?props.item.draftKind==='warn':props.item.publications?.some(p=>p.kind==='warn'))
const choosing=computed(()=>props.item.state==='draft'&&!props.item.draftKind)
const available=computed(()=>{
  if(choosing.value)return ['archive']
  if(warning.value)return props.item.state==='draft'?['warn','archive']:['deliver']
  return actions[props.item.state]
})
const active=computed(()=>channel.value?.notices.find(n=>n.documentId===channel.value?.documentId&&!n.revokedAt))
const isDelivery=computed(()=>action.value==='deliver'||action.value==='deliverDigital')
const results:Record<string,string>={
  archive:'Archivo sin sanción ni antecedente',
  sanction:'Sanción con antecedente disciplinario',
  sanctionNoRecord:'Sanción sin antecedente disciplinario',
}
const closing=computed(()=>action.value==='close'||(isDelivery.value && props.item.state==='resolved'))
const closingOutcome=computed(()=>{
  if(!closing.value)return
  const kind=action.value==='close'?'decide':'resolve'
  return props.item.publications?.find(p=>p.kind===kind)?.outcome
})
const needsOutcome=computed(()=>['decide','resolve'].includes(action.value)||(closing.value&&!closingOutcome.value))
const notify=ref(true)
const communicate=computed(()=>['warn','approve','deadline','decide','resolve','close'].includes(action.value) || isDelivery.value && (!!until.value || closing.value))
const notifyContact=computed(()=>communicate.value && notify.value && channel.value?.notifyBoth ? channel.value.pair?.key : undefined)
watch(notifyContact,()=>{confirmed.value=false})
const completeWarning=computed(()=>props.canWarn && !!props.item.guidance?.trim() &&
  props.item.facts.every(f=>f.day && f.story.trim() && (f.incidentId||props.item.files.some(a=>a.factId===f.id))))
const canAdvance=computed(()=>confirmed.value && (action.value!=='warn'||completeWarning.value) &&
  (!communicate.value || !!channel.value || !props.item.publications) && (action.value!=='correctTerm'||!!channel.value?.correctionDays&&!!text.value.trim()) && (!needsOutcome.value || !!outcome.value))
async function addExchange(){
  const prefix=(text.value?'\n':'')+'Pregunta: '
  const position=text.value.length+prefix.length
  text.value+=prefix+'\nRespuesta: '
  confirmed.value=false
  await nextTick()
  editor.value?.focus()
  editor.value?.setSelectionRange(position,position)
}
let revision=0
async function refresh(){
  const seq=++revision
  channel.value=undefined;checked.value=false;reasons.value={};confirmed.value=false
  if(!props.signer||!props.item.publications?.length && !['approve','warn'].includes(action.value))return
  try{
    const response=await discipline.get<Channel>(root+'/'+props.item.id+'/notices')
    if(seq!==revision)return
    channel.value=response
    if(response.version && response.version>props.item.version){
      const current=await discipline.get<RecordData>(root+'/'+props.item.id)
      if(seq===revision && current.id===props.item.id){
        action.value=''
        emit('update',current)
      }
    }
  }catch{if(seq===revision)error.value='No se pudo consultar el canal privado. Vuelve a abrir el expediente.'}
}
watch(()=>[props.item.id,props.item.version,props.signer],refresh,{immediate:true})
const limit=computed(()=>props.item.state==='waiting'?props.item.deadline:props.item.reviewUntil)
const date=(s:string)=>new Date(s).toLocaleString('es-CO',{timeZone:'America/Bogota'})
const utc=(s:string)=>s?new Date(s+'-05:00').toISOString():null
watch(outcome,()=>{confirmed.value=false})
watch(vacationUntil,()=>{
  if(vacationUntil.value)until.value=''
  confirmed.value=false
})
watch(action,()=>{
  vacationUntil.value=outcome.value=at.value=until.value=text.value=review.value=error.value=''
  confirmed.value=false
  notify.value=true
  findings.value=props.item.facts.map(()=>'')
  if(['approve','warn'].includes(action.value) && !channel.value)void refresh()
})
watch([()=>props.item.id,()=>props.item.draftKind],()=>{action.value=''})
async function request(path:string,input:unknown,upload=false){
  if(pending.value||props.disabled)return
  pending.value=true;emit('pending',true);error.value=''
  try{
    const item=await discipline.post<RecordData>(root+'/'+props.item.id+path,input,{timeout:90000})
    if(item.id!==props.item.id)return
    emit('update',item)
    if(!upload)action.value=''
    else confirmed.value=false
  }catch(e){error.value=(e as Error).message}
  finally{pending.value=false;emit('pending',false)}
}
function advance(){
  if(!canAdvance.value)return
  void request('/actions',{outcome:needsOutcome.value?outcome.value:undefined,version:props.item.version,action:action.value,text:text.value,at:utc(at.value),until:utc(until.value),vacationUntil:vacationUntil.value||undefined,review:review.value,findings:findings.value,confirmed:confirmed.value,notifyContact:notifyContact.value})
}
function attach(e:Event){
  const input=e.target as HTMLInputElement,file=input.files?.[0];input.value=''
  if(!file)return
  try{validateLeaveFile(file)}catch(e){error.value=(e as Error).message;return}
  const data=new FormData();data.set('file',file);data.set('version',String(props.item.version))
  void request('/responses/files',data,true)
}
</script>
