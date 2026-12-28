<template>
  <main class="cases mx-auto max-w-6xl space-y-4">
    <header class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="text-2xl font-bold tracking-tight">Faltas y seguimiento</h1>
      <button v-if="record" @click="task(back)" :disabled="busy||processing">Volver a la bandeja</button>
    </header>
    <div v-if="error" role="alert" class="rounded-lg bg-red-50 p-3 text-red-900">{{error}}
      <button v-if="dirty" @click="flush">Reintentar guardado</button>
      <button v-if="!record" @click="load">Actualizar</button>
    </div>
    <div v-if="!context && !error">Cargando…</div>
    <section v-else-if="context && !record" class="space-y-3">
      <div class="flex flex-wrap gap-2">
        <select v-model="person" aria-label="Empleado" @change="reload"><option :value="0">Todos los empleados</option>
          <option v-for="p in context.people" :key="p.id" :value="p.id">{{p.name}}</option>
        </select>
        <select v-model="state" aria-label="Estado" @change="reload"><option value="">Todos los estados</option>
          <option v-for="(title,key) in groups" :key="key" :value="key">{{title}}</option>
        </select>
        <button class="primary" :disabled="!person || busy" @click="choose(person)">Registrar novedad</button>
      </div>
      <p v-if="!person" class="text-sm">Elige un empleado para registrar una novedad.</p>
      <details v-if="!person" class="text-sm">
        <summary>Probar la IA sin crear un expediente</summary>
        <p class="my-2">{{example.story}}</p>
        <button :disabled="!!thinking" @click="suggest(example)">{{thinking?'Revisando…':'Revisar ejemplo con IA'}}</button>
        <div v-if="answers.example && !thinking" class="mt-3 max-w-2xl space-y-2" role="status">
          <b>{{answers.example.mode==='ai'?'Sugerencias de IA':'Revisión local del RIT'}}</b>
          <p v-if="answers.example.message">{{answers.example.message}}</p>
          <div v-for="item in answers.example.items" :key="item.code" class="border-l-2 border-emerald-600 pl-3">
            <b>Art. {{item.code}} · pág. {{rule(item.code)?.page}}</b> {{item.reason}}
            <p>{{item.question}}</p>
          </div>
        </div>
      </details>
      <p v-if="busy" role="status">Cargando…</p>
      <p v-else-if="!rows.length" class="rounded-lg bg-slate-50 p-5">Sin expedientes para esta selección.</p>
      <button v-for="r in rows" :key="r.id" class="flex w-full flex-wrap justify-between gap-2 text-left" :disabled="busy" @click="task(()=>edit(r.id))">
        <span class="min-w-0"><strong>{{r.employee}}</strong><small class="block font-normal text-slate-600">{{date(r.updatedAt)}}</small>
          <span class="block max-w-prose truncate font-normal">{{r.summary}}</span>
        </span>
        <span>{{nextAction(r)}}<small v-if="r.dueAt" class="block font-normal">Plazo · {{date(r.dueAt)}}</small></span>
      </button>
      <div v-if="page>1||more" class="flex gap-3"><button :disabled="page===1||busy" @click="move(-1)">Anterior</button><button :disabled="!more||busy" @click="move(1)">Siguiente</button></div>
    </section>
    <template v-else-if="context && record">
      <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-emerald-50 p-4 text-emerald-950">
        <div><h2 class="text-xl font-semibold">{{record.employee}}</h2>{{record.branch}} · {{labels[record.state]}}</div>
        <span class="text-sm" role="status">{{saving?'Guardando…':dirty?'Cambios sin guardar':record.version?'Guardado · v'+record.version:'Sin guardar'}} · RIT {{context.regulation}}</span>
      </div>
      <p v-if="contextHint" class="bg-amber-50 p-3">{{contextHint}}</p>
      <fieldset v-for="(fact,i) in record.facts" :key="fact.id" :disabled="busy||processing" class="grid min-w-0 gap-6 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-2 md:p-6">
        <div class="min-w-0 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2"><h3 class="text-lg font-bold">Hecho {{i+1}}</h3>
            <label>Fecha <input type="date" :value="fact.day||''" :disabled="!!fact.incidentId||!editable" @input="fact.day=($event.target as HTMLInputElement).value||null;change()" /></label>
          </div>
          <label class="block font-semibold">¿Qué ocurrió?
            <textarea v-model="fact.story" :readonly="!editable" @input="change(fact)" class="mt-2 w-full font-normal" rows="5" maxlength="3000" placeholder="Describe lo que observaste o lo que te reportaron." />
          </label>
          <div v-if="editable" class="flex flex-wrap gap-2">
            <button class="primary" :disabled="!fact.story.trim()||!!thinking" @click="suggest(fact)">{{thinking===fact.id?'Revisando…':'Revisar con IA'}}</button>
            <button v-if="record.facts.length>1 && !fact.incidentId && !record.files.some(f=>f.factId===fact.id)" @click="record.facts.splice(i,1);change()">Quitar hecho</button>
          </div>
          <DeliveryStaySummary v-if="fact.stayContext" :context="fact.stayContext" with-map />
          <div v-if="fact.incidentId" class="text-sm">{{fact.observation}}
            <router-link v-if="record.version" class="mx-2 font-semibold text-emerald-800 underline" :to="{path:'/delivery-incidents',query:{incident:fact.incidentId}}">Ver incidente #{{fact.incidentId}}</router-link>
            <button v-if="record.version" @click="task(()=>download('sources/'+fact.incidentId,'seguimiento.json'))">Ver datos GPS #{{fact.incidentId}}</button>
          </div>
          <h3 class="font-semibold">Soportes</h3>
          <div v-for="file in record.files.filter(f=>f.factId===fact.id)" :key="file.id" class="flex flex-wrap gap-2">
            <button class="break-all" @click="task(()=>download('files/'+file.id,file.name))">{{file.name}}</button>
            <button v-if="editable" @click="task(()=>remove(file.id))">Quitar</button>
          </div>
          <label v-if="editable||record.state==='amending'" class="block text-sm">Hasta 5 archivos privados por hecho (150 MiB en total). MP4 o MOV hasta 100 MiB por video. PDF, JPG o PNG hasta 5 MiB.
            <input class="mt-1 block w-full" type="file" multiple accept=".mp4,.mov,.pdf,.png,.jpg,.jpeg" @change="upload($event,fact.id)" />
          </label>
          <p v-if="uploadFact===fact.id" class="break-all text-sm font-medium text-emerald-800" role="status">{{transfer}}</p>
        </div>
        <div class="min-w-0 space-y-3 md:border-l md:border-slate-200 md:pl-6">
          <h3 class="text-lg font-bold">Artículos {{editable?'para revisar':'seleccionados'}}</h3>
          <template v-if="editable && answers[fact.id]">
            <p class="text-sm text-emerald-800">{{answers[fact.id]?.mode==='ai'?'Sugerencias de IA. Confirma cada referencia.':''}} {{answers[fact.id]?.message}}</p>
            <div v-for="item in answers[fact.id]?.items" :key="item.code" class="space-y-1 border-b border-slate-200 pb-3">
              <label class="font-semibold"><input type="checkbox" v-model="fact.articles" :value="item.code" @change="change()" /> Art. {{item.code}}</label>
              <p class="text-sm">{{item.reason}}</p><p class="text-sm text-amber-900">{{item.question}}</p>
              <details class="text-sm"><summary>Leer RIT · pág. {{rule(item.code)?.page}}</summary>{{rule(item.code)?.text}}</details>
            </div>
          </template>
          <div v-for="code in fact.articles" :key="code" class="rounded-lg bg-emerald-50 p-3 text-sm">
            <b>Art. {{code}} · pág. {{rule(code)?.page}}</b> {{rule(code)?.text}}
            <button v-if="editable" @click="fact.articles=fact.articles.filter(c=>c!==code);change()">Quitar</button>
          </div>
          <p v-if="editable && (fact.articles.some(a=>phoneRules.includes(a))||/celular|teléfono/i.test(fact.story))" class="text-sm text-slate-700">
            <b>Uso del celular</b> · El 124.3 exige uso personal ocasional sin afectar el servicio. El 124.16 exige reiteración y afectación. Verifica si lo usaba para trabajar y describe solo lo observado.
          </p>
          <details v-if="editable"><summary>Buscar manualmente en el RIT</summary>
            <input v-model="search[fact.id]" class="my-2 w-full" type="search" placeholder="Palabra o numeral" />
            <div class="max-h-56 space-y-2 overflow-auto">
              <label v-for="r in filterRules(fact)" :key="r.code" class="block text-sm"><input type="checkbox" :value="r.code" v-model="fact.articles" @change="change()" /> <b>{{r.code}}</b> {{r.text}}</label>
            </div>
          </details>
        </div>
      </fieldset>
      <fieldset v-if="editable" :disabled="busy||processing" class="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
        <h3 class="text-lg font-bold">Tipo de comunicación</h3>
        <p v-if="!record.facts.some(f=>f.articles.length)" class="text-sm">Selecciona los artículos del RIT para contrastar los hechos con comunicaciones anteriores.</p>
        <p v-else-if="previousError" class="text-sm text-amber-900">No se pudo consultar el historial. Verifícalo antes de emitir.</p>
        <p v-else-if="!record.facts.every(f=>f.day)" class="text-sm">Indica la fecha de cada hecho para revisar comunicaciones anteriores.</p>
        <template v-else-if="previous">
          <p v-if="!related.length" class="text-sm">Sin coincidencias previas en esta sede. Comprueba si hubo comunicaciones por conductas similares.</p>
          <div v-else class="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
            <b>Comunicaciones para revisar</b>
            <p v-for="(p,i) in related" :key="i">{{p.warning?'Llamado escrito':'Sanción'}} · Art. {{p.articles.join(', ')}} · Hecho del {{p.day.split('-').reverse().join('/')}} · Entrega {{date(p.deliveredAt)}}</p>
            <p>Confirma que la entrega fue anterior y la conducta similar. La repetición requiere valoración individual.</p>
          </div>
        </template>
        <p v-else class="text-sm" role="status">Consultando comunicaciones anteriores…</p>
        <div class="flex flex-wrap gap-2">
          <button v-for="choice in choices" :key="choice.kind" type="button" :aria-pressed="record.draftKind===choice.kind" :class="{primary:record.draftKind===choice.kind}" @click="selectKind(choice.kind)">{{choice.title}}</button>
        </div>
        <template v-if="record.draftKind==='warn'">
          <p class="text-sm">Orientación correctiva sin sanción ni descargos. Se cierra al confirmar la entrega.</p>
          <p v-if="!canWarn" class="text-sm text-amber-900">Selecciona en cada hecho un numeral del artículo 124 que contemple el llamado escrito. Revisa si hay numerales incompatibles.</p>
          <label class="block font-semibold">Qué debe corregir
            <textarea class="mt-1 w-full font-normal" v-model="record.guidance" maxlength="600" rows="2" @input="change()" />
          </label>
        </template>
        <p v-else-if="record.draftKind==='approve'" class="text-sm">Se comunicarán los hechos y pruebas para que el trabajador pueda presentar descargos antes de una decisión.</p>
        <p v-else-if="canWarn" class="text-sm">La escala contempla llamado escrito para la primera vez. Revisa la gravedad y si hubo comunicaciones previas antes de elegir.</p>
        <p v-else class="text-sm">Revisa la escala del artículo 124 para cada hecho. Si se va a valorar una sanción, corresponde el trámite formal.</p>
        <details class="text-sm"><summary>Criterios del RIT · Arts. 122 y 124</summary>
          <p>Valora gravedad, perjuicio y repetición. Tres faltas leves en 30 días o dos graves en 90 días pueden justificar una calificación distinta. Tras tres llamados escritos se puede iniciar el trámite formal. Ninguna medida es automática.</p>
          <p>Se comparan los numerales en esta sede durante los dos años anteriores al hecho. Para uso del celular también se contrastan los artículos 117.12, 124.3 y 124.16. Revisa también otras comunicaciones, su vigencia y si hubo continuidad.</p>
        </details>
      </fieldset>
      <div v-if="!processing" class="flex flex-wrap items-center gap-2">
        <template v-if="editable">
          <button :disabled="busy||record.facts.length>=20" @click="record.facts.push(newFact());change()">Agregar hecho</button>
          <details><summary>Vincular otro incidente</summary>
            <input v-model.number="incident" type="number" min="1" placeholder="Número de incidente" />
            <button :disabled="!incident||busy" @click="task(()=>attachIncident(Number(incident)))">Vincular</button>
          </details>
          <button class="primary" :disabled="busy||saving" @click="save">Guardar borrador</button>
        </template>
      </div>
      <DisciplinaryProcedure v-if="record.version" :item="record" :signer="context.signer" :disabled="busy||dirty||saving" :can-warn="canWarn"
        @pending="processing=$event" @update="record=$event" @download="(path,name)=>task(()=>download(path,name))" />
      <details><summary>Historial</summary><p v-for="event in record.history" :key="event.version">{{date(event.at)}} · {{events[event.kind]||event.kind}} · Usuario {{event.actor}} {{event.text}}</p></details>
    </template>
  </main>
</template>
<script setup lang="ts">
import DeliveryStaySummary from '@/components/delivery/DeliveryStaySummary.vue'
import DisciplinaryProcedure from '@/components/users/DisciplinaryProcedure.vue'
import {computed,ref,watch} from 'vue'
import {useRoute} from 'vue-router'
import {useBranchContextStore} from '@/store/branchContext'
import {newFact,useDisciplinaryDraft} from '@/composables/useDisciplinaryDraft'
import {discipline as api,disciplinaryLabels as labels,root,type Context,type Fact,type RecordData} from '@/services/MainAPI/discipline'
const {record,dirty,busy,saving,error,transfer,uploadFact,previous,previousError,editable,answers,thinking,contextHint,task,change,flush,start,edit,attachIncident,suggest,upload,remove,download}=useDisciplinaryDraft()
const route=useRoute(),branch=useBranchContextStore()
const example:Fact={id:'example',day:null,story:'Se reportó una llegada tarde de 18 minutos. Está pendiente verificar si había autorización para cambiar el turno.',articles:[]}
const processing=ref(false),context=ref<Context>(),rows=ref<RecordData[]>([]),page=ref(1),more=ref(false),person=ref(0),state=ref(''),incident=ref<number>(),search=ref<Record<string,string>>({})
const groups={drafts:'Borradores',waitingResponse:'Esperando respuesta',todo:'Por resolver',closed:'Cerrados'}
function nextAction(row:RecordData){
  if(row.checkDelivery)return 'Verificar entrega'
  if(row.state==='waiting'&&!row.dueAt)return 'Confirmar plazo'
  if(row.dueAt && Date.parse(row.dueAt)<=Date.now())return row.state==='waiting'?'Valorar descargos':'Revisar impugnación'
  return labels[row.state]
}
const events:Record<string,string>={warn:'Llamado escrito emitido',notice:'Aviso privado solicitado',revoke:'Acceso retirado',created:'Creación',edited:'Edición',correctTerm:'Corrección de plazo antes de entregar',uploaded:'Anexo',removed:'Soporte retirado',approve:'Apertura aprobada',deliver:'Entrega',amend:'Nuevo traslado',verbal:'Acta',response:'Descargos',responseFile:'Prueba recibida',requestVerbal:'Diligencia solicitada',deadline:'Plazo',decide:'Decisión',appeal:'Impugnación',resolve:'Resolución',archive:'Archivo',close:'Cierre'}
const date=(value:string)=>new Date(value).toLocaleString('es-CO',{timeZone:'America/Bogota'})
function rule(code:string){return context.value?.rules.find(r=>r.code===code)}
const choices=[{kind:'warn',title:'Llamado de atención escrito'},{kind:'approve',title:'Apertura de proceso disciplinario'}] as const
const canWarn=computed(()=>!!record.value?.facts.every(f=>f.articles.some(a=>rule(a)?.writtenFirst) &&
  f.articles.every(a=>!a.startsWith('124.')||rule(a)?.writtenFirst)))
function selectKind(kind:'warn'|'approve'){
  const item=record.value!
  if(item.draftKind===kind)return
  item.draftKind=kind
  if(kind==='warn' && !item.guidance && item.facts.length===1 && item.facts[0].articles.includes('124.3'))
    item.guidance='Reserve el uso personal del celular para los descansos y mantenga la atención en sus tareas. Si necesita atender una urgencia, avise a la persona encargada.'
  change()
}
const phoneRules=['117.12','124.3','124.16']
const related=computed(()=>previous.value?.filter(p=>record.value?.facts.some(f=>{
  if(!f.day || !p.articles.some(a=>f.articles.includes(a)||phoneRules.includes(a)&&f.articles.some(b=>phoneRules.includes(b))))return false
  const end=new Date(p.day+'T00:00:00Z')
  end.setUTCFullYear(end.getUTCFullYear()+2)
  return p.day<=f.day && f.day<end.toISOString().slice(0,10) && Date.parse(p.deliveredAt)<=Date.parse(f.day+'T23:59:59.999-05:00')
}))??[])
function filterRules(f:Fact){
  const q=search.value[f.id]?.toLowerCase().trim()||''
  return context.value?.rules.filter(r=>r.code.includes(q)||r.text.toLowerCase().includes(q))
}
function choose(id:number){
  const profile=context.value?.people.find(p=>p.id===id)
  if(!profile||!context.value)throw new Error('El empleado no está disponible en esta sede.')
  start(profile,context.value.branchId)
}
async function list(){
  const result=await api.get<{items:RecordData[];hasNextPage:boolean}>(root,{params:{branchId:context.value?.branchId,page:page.value,state:state.value,userId:person.value||undefined}})
  rows.value=result.items;more.value=result.hasNextPage
}
function reload(){page.value=1;void task(list)}
function move(n:number){page.value+=n;void task(list)}
function save(){if(!record.value?.version)change();void flush()}
async function back(){
  if(!await flush())return
  record.value=undefined;await list()
}
function load(){
  void task(async()=>{
    if(!await flush())return
    context.value=undefined;record.value=undefined;rows.value=[];person.value=0;page.value=1
    context.value=await api.get<Context>(root+'/context',{params:{branchId:branch.selectedBranchId||Number(route.query.branch)||undefined}})
    if(typeof route.query.caseId==='string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(route.query.caseId))await edit(route.query.caseId)
    else if(route.query.incident)await attachIncident(Number(route.query.incident),s=>choose(s.userId))
    else if(route.query.employee)choose(Number(route.query.employee))
    else await list()
  })
}
watch(()=>[branch.revision,route.fullPath],load,{immediate:true})
</script>
<style>
.cases{color:#1e3435}
.cases button,.cases input:not([type=checkbox]),.cases select,.cases textarea{padding:.55rem .75rem;border:1px solid #b7cac6;border-radius:.5rem;background:white;max-width:100%}
.cases button,.cases summary{color:#006450;cursor:pointer;font-weight:600;font-size:.9rem}
.cases button:hover{background:#edf8f4}
.cases .primary{background:#006450;color:white}
.cases .primary:hover{background:#06493d}
.cases :disabled{cursor:default;opacity:.65}
.cases input[type=checkbox]{accent-color:#006450;width:1.05rem;height:1.05rem;vertical-align:middle}
</style>
