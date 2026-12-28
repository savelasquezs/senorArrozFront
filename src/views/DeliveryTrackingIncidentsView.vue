<template>
  <div class="contents">
  <div class="space-y-6 p-4 sm:p-6">
    <header class="overflow-hidden rounded-2xl border border-emerald-100 bg-gradient-to-r from-emerald-50 via-white to-blue-50 p-5 sm:p-6">
      <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div class="flex items-start gap-4">
          <div class="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700 shadow-sm"><MapIcon class="h-6 w-6" /></div>
          <div>
            <div class="flex flex-wrap items-center gap-2"><h1 class="text-2xl font-bold tracking-tight text-gray-900">Revisión de seguimiento</h1><span class="rounded-full bg-white/90 px-2.5 py-1 text-xs font-semibold text-gray-600 shadow-sm">{{ totalCount }} casos</span></div>
            <p class="mt-1 max-w-2xl text-sm leading-6 text-gray-600">Analiza apagados de ubicación, permanencias, recorrido y estado del dispositivo antes de registrar una decisión administrativa.</p>
          </div>
        </div>
        <div class="flex flex-wrap gap-2">
          <BaseButton variant="outline" @click="openExplorer"><PlayIcon class="h-4 w-4" /> Explorar recorridos</BaseButton>
          <BaseButton variant="outline" :loading="loading" @click="loadIncidents"><ArrowPathIcon class="h-4 w-4" /> Actualizar</BaseButton>
        </div>
      </div>
    </header>

    <BaseCard padding="lg">
      <div class="mb-5 flex items-center gap-2"><FunnelIcon class="h-5 w-5 text-emerald-600" /><div><h2 class="font-semibold text-gray-900">Filtrar casos</h2><p class="text-xs text-gray-500">Consulta por sucursal, domiciliario, tipo de caso, estado y periodo de captura.</p></div></div>
      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
        <label v-if="authStore.isSuperadmin" class="text-sm font-medium text-gray-700">
          Sucursal
          <select v-model="branchId" class="mt-1.5 w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100">
            <option value="">Todas</option>
            <option v-for="branch in branches" :key="branch.id" :value="String(branch.id)">{{ branch.name }}</option>
          </select>
        </label>
        <label class="text-sm font-medium text-gray-700">
          Domiciliario
          <select v-model="deliverymanId" :disabled="filterOptionsLoading || Boolean(filterOptionsError) || !filterOptions.deliverymen.length"
            class="mt-1.5 w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 disabled:bg-gray-50 disabled:text-gray-400">
            <option value="">Todos</option>
            <option v-for="deliveryman in filterOptions.deliverymen" :key="deliveryman.id" :value="String(deliveryman.id)">{{ deliveryman.name }}</option>
          </select>
        </label>
        <label class="text-sm font-medium text-gray-700">
          Tipo de caso
          <select v-model="incidentType" :disabled="filterOptionsLoading || Boolean(filterOptionsError) || !availableIncidentTypes.length"
            class="mt-1.5 w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 disabled:bg-gray-50 disabled:text-gray-400">
            <option value="">Todos</option>
            <option v-for="option in availableIncidentTypes" :key="option.value" :value="option.value">{{ option.label }}</option>
          </select>
        </label>
        <label class="text-sm font-medium text-gray-700">
          Estado
          <select v-model="reviewStatus" class="mt-1.5 w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100">
            <option value="">Todos</option>
            <option v-if="disciplineAccess.staff" value="with_case">Con expediente</option>
            <option v-for="option in reviewStatusOptions" :key="option.value" :value="option.value">{{ option.label }}</option>
          </select>
        </label>
        <BaseYmdDateRangePicker v-model:from-date="fromDate" v-model:to-date="toDate"
          label="Periodo" class="sm:col-span-2 lg:col-span-2" />
      </div>
      <p v-if="filterOptionsError" class="mt-2 text-xs text-red-600">{{ filterOptionsError }}</p>
      <div class="mt-4 flex justify-end">
        <BaseButton @click="applyFilters"><MagnifyingGlassIcon class="h-4 w-4" /> Aplicar filtros</BaseButton>
      </div>
    </BaseCard>

    <BaseCard padding="none" class="overflow-hidden">
      <div class="flex items-center justify-between border-b border-gray-100 px-5 py-4"><div><h2 class="font-semibold text-gray-900">Casos encontrados</h2><p class="text-xs text-gray-500">La clasificación automática se presenta como contexto, no como decisión final.</p></div><span class="text-xs font-medium text-gray-500">Página {{ page }}</span></div>
      <BaseLoading v-if="loading" text="Cargando incidentes..." class="py-16" />
      <div v-else-if="loadError" class="p-8 text-center">
        <p class="text-sm text-red-700">{{ loadError }}</p>
        <BaseButton class="mt-4" variant="outline" @click="loadIncidents">Reintentar</BaseButton>
      </div>
      <div v-else-if="items.length === 0" class="p-14 text-center">
        <ClipboardDocumentCheckIcon class="mx-auto h-12 w-12 text-gray-300" /><p class="mt-3 font-medium text-gray-700">No hay casos pendientes</p><p class="mt-1 text-sm text-gray-500">No se encontraron incidentes con los filtros seleccionados.</p>
      </div>
      <template v-else>
        <div class="hidden overflow-x-auto md:block">
          <table class="min-w-full divide-y divide-gray-200 text-sm">
            <thead class="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
              <tr>
                <th class="px-4 py-3">Domiciliario / jornada</th>
                <th class="px-4 py-3">Caso</th>
                <th class="px-4 py-3">Pedido</th>
                <th class="px-4 py-3">GPS / internet</th>
                <th class="px-4 py-3">Revisión</th>
                <th class="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-100 bg-white">
              <tr v-for="incident in items" :key="incident.id" class="transition-colors hover:bg-emerald-50/40">
                <td class="px-4 py-3">
                  <div class="flex items-center gap-3"><div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 font-semibold text-emerald-700">{{ incident.deliverymanName.charAt(0).toUpperCase() }}</div><div><p class="font-semibold text-gray-900">{{ incident.deliverymanName }}</p>
                  <p class="text-xs text-gray-500">{{ incident.branchName }} · Jornada #{{ incident.workSessionId }}</p>
                  </div></div>
                </td>
                <td class="px-4 py-3">
                  <p class="font-medium">{{ incidentTypeLabel(incident.incidentType) }}</p>
                  <p class="text-xs text-gray-500">{{ formatDateTime(incident.startedAt) }} · {{ formatDuration(incident.durationSeconds) }}</p>
                  <p v-if="incident.incidentType === 'stay'" class="text-xs text-gray-500">{{ classificationLabel(incident.automaticClassification) }}</p>
                  <p v-if="incident.interruptionCause" class="text-xs text-amber-700">{{ interruptionCauseLabel(incident.interruptionCause) }} · {{ interruptionCertaintyLabel(incident.interruptionCertainty) }}</p>
                </td>
                <td class="max-w-xs px-4 py-3">
                  <p v-if="incident.orderId" class="font-medium">#{{ incident.orderId }}</p>
                  <p class="truncate text-xs text-gray-500">{{ incident.orderAddress || 'Sin pedido relacionado' }}</p>
                  <p v-if="incident.distanceToOrderMeters != null" class="text-xs text-gray-500">{{ formatMeters(incident.distanceToOrderMeters) }} del destino</p>
                </td>
                <td class="px-4 py-3 text-xs">
                  <p>{{ stateLabel('GPS', incident.gpsEnabled) }}</p>
                  <p>{{ stateLabel('Internet', incident.internetAvailable) }}</p>
                  <p v-if="incident.incidentType === 'stay'">Precisión {{ formatMeters(incident.averageAccuracyMeters) }}</p>
                </td>
                <td class="px-4 py-3">
                  <router-link v-if="incident.disciplinaryCaseId && disciplineAccess.staff" :to="caseRoute(incident)" class="text-sm font-semibold text-emerald-800 hover:underline">
                    {{ caseLabel(incident) }}
                  </router-link>
                  <BaseBadge v-else :variant="reviewVariant(incident.reviewStatus)" size="sm">{{ reviewStatusLabel(incident.reviewStatus) }}</BaseBadge>
                </td>
                <td class="px-4 py-3 text-right"><BaseButton size="sm" variant="outline" @click="openDetail(incident.id)">Revisar</BaseButton></td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="divide-y divide-gray-100 md:hidden">
          <button v-for="incident in items" :key="incident.id" type="button" class="w-full p-4 text-left hover:bg-gray-50" @click="openDetail(incident.id)">
            <div class="flex items-start justify-between gap-3">
              <div><p class="font-semibold text-gray-900">{{ incident.deliverymanName }}</p><p class="text-xs text-gray-500">{{ formatDateTime(incident.startedAt) }} · {{ formatDuration(incident.durationSeconds) }}</p></div>
              <BaseBadge v-if="incident.disciplinaryCaseId" variant="info" size="sm">{{ caseLabel(incident) }}</BaseBadge>
              <BaseBadge v-else :variant="reviewVariant(incident.reviewStatus)" size="sm">{{ reviewStatusLabel(incident.reviewStatus) }}</BaseBadge>
            </div>
            <p class="mt-2 text-sm text-gray-700">{{ incidentTypeLabel(incident.incidentType) }}<span v-if="incident.incidentType === 'stay'"> · {{ classificationLabel(incident.automaticClassification) }}</span></p>
            <p v-if="incident.interruptionCause" class="mt-1 text-xs text-amber-700">{{ interruptionCauseLabel(incident.interruptionCause) }} · {{ interruptionCertaintyLabel(incident.interruptionCertainty) }}</p>
            <p class="mt-1 truncate text-xs text-gray-500">{{ incident.orderAddress || 'Sin pedido relacionado' }}</p>
          </button>
        </div>

        <BasePagination :current-page="page" :total="totalCount" :per-page="pageSize" @change="changePage" />
      </template>
    </BaseCard>

    <BaseDialog v-model="detailOpen" title="Revisión del incidente" size="6xl" :close-on-backdrop="!saving">
      <BaseLoading v-if="detailLoading" text="Cargando evidencia..." class="py-16" />
      <div v-else-if="detail" class="space-y-6">
        <div class="flex flex-col gap-3 border-b border-gray-100 pb-5 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 class="text-xl font-bold text-gray-900">{{ detail.deliverymanName }}</h2>
            <p class="text-sm text-gray-500">{{ detail.branchName }} · Jornada #{{ detail.workSessionId }} · Incidente #{{ detail.id }}</p>
          </div>
          <div class="flex flex-wrap gap-2">
            <BaseBadge variant="warning">{{ incidentTypeLabel(detail.incidentType) }}</BaseBadge>
            <BaseBadge v-if="detail.incidentType === 'stay'" variant="info">{{ classificationLabel(detail.automaticClassification) }}</BaseBadge>
            <span v-if="dispatchLabel" class="text-xs font-medium text-slate-600">{{ dispatchLabel }}</span>
            <BaseBadge v-if="detail.disciplinaryCaseId" variant="info">{{ caseLabel(detail) }}</BaseBadge>
            <BaseBadge v-else :variant="reviewVariant(reviewForm.reviewStatus)">{{ reviewStatusLabel(reviewForm.reviewStatus) }}</BaseBadge>
          </div>
        </div>

        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Fact label="Inicio" :value="formatDateTime(detail.startedAt)" />
          <Fact :label="detail.incidentType === 'stay' ? 'Evidencia hasta' : 'Recuperación'" :value="detail.incidentType === 'stay' ? formatDateTime(detail.evidenceThrough || detail.endedAt || detail.startedAt) : detail.evidenceComplete && detail.endedAt ? formatDateTime(detail.endedAt) : 'No registrada'" />
          <Fact :label="detail.incidentType === 'stay' ? 'Duración respaldada' : 'Duración registrada'" :value="formatDuration(detail.durationSeconds)" />
          <Fact v-if="detail.incidentType === 'stay' && detail.sampleAgreementPercent != null" label="Muestras coincidentes" :value="`${detail.sampleAgreementPercent}%`" />
          <Fact :label="detail.incidentType === 'stay' ? 'Puntos agrupados' : 'Puntos de evidencia'" :value="String(detail.incidentType === 'stay' ? detail.pointCount : detail.locations.length)" />
          <Fact v-if="detail.incidentType === 'tracking_interruption'" label="Ruta activa" :value="detail.deliveryRouteId ? `#${detail.deliveryRouteId}` : 'No identificada'" />
          <Fact v-if="detail.incidentType === 'stay'" label="Precisión promedio" :value="formatMeters(detail.averageAccuracyMeters)" />
          <Fact v-if="detail.incidentType === 'stay'" label="Radio observado" :value="formatMeters(detail.radiusMeters)" />
          <Fact v-if="detail.incidentType === 'stay'" label="Distancia a sucursal" :value="formatNullableMeters(detail.distanceToBranchMeters)" />
          <Fact v-if="detail.incidentType === 'stay'" label="Distancia al destino" :value="formatNullableMeters(detail.distanceToOrderMeters)" />
        </div>

        <DeliveryStaySummary v-if="detail.stayContext" :context="detail.stayContext" />
        <p v-if="detail.evidenceRetracted" class="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">La evidencia recuperada ya no respalda esta permanencia. Se conserva el historial y cualquier revisión administrativa anterior.</p>
        <div v-if="detail.incidentType === 'tracking_interruption' && lastKnownLocation" class="rounded-lg border border-gray-200 p-3 text-sm">
          <span class="font-medium">Última ubicación conocida, no actual: </span>
          <a class="underline" :href="mapUrl(lastKnownLocation.latitude, lastKnownLocation.longitude)" target="_blank" rel="noopener noreferrer">{{ formatDateTime(lastKnownLocation.recordedAt) }}</a>
        </div>
        <div v-if="detail.interruptionCause" class="rounded-xl border border-amber-100 bg-amber-50 p-4 text-sm text-amber-900">
          <p class="font-semibold">Causa observada</p>
          <p class="mt-1">{{ interruptionCauseLabel(detail.interruptionCause) }}</p>
          <p class="mt-1 text-xs font-medium">{{ interruptionCertaintyLabel(detail.interruptionCertainty) }}</p>
        </div>

        <div v-if="detail.orderId" class="rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm">
          <p class="font-semibold text-blue-900">Pedido de referencia #{{ detail.orderId }}</p>
          <p class="mt-1 text-blue-800">{{ detail.orderAddress || 'Dirección no disponible' }}</p>
          <p class="mt-1 text-xs text-blue-700">Estado registrado: {{ orderStatusLabel(detail.orderStatus) }}</p>
        </div>

        <section>
          <h3 class="mb-3 text-base font-semibold text-gray-900">{{ detail.incidentType === 'location_disabled' ? 'Ubicaciones antes y después del apagado' : 'Recorrido y puntos conservados' }}</h3>
          <div class="mb-3 flex gap-2">
            <BaseButton size="sm" :variant="mapMode === 'playback' ? 'primary' : 'outline'" @click="showPlayback">Reproducción</BaseButton>
            <BaseButton size="sm" :variant="mapMode === 'evidence' ? 'primary' : 'outline'" @click="mapMode = 'evidence'">Evidencia estática</BaseButton>
          </div>
          <div v-if="mapMode === 'playback'" class="space-y-3">
            <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto]">
              <BaseInput v-model="contextFrom" label="Desde (hora Colombia)" type="datetime-local" />
              <BaseInput v-model="contextTo" label="Hasta (hora Colombia)" type="datetime-local" />
              <BaseButton class="self-end" :loading="playbackLoading" @click="loadContextPlayback()">Cargar recorrido</BaseButton>
            </div>
            <p v-if="contextRecoveryMissing" class="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">La recuperación aún no ha sido registrada.</p>
            <BaseLoading v-if="playbackLoading" text="Cargando recorrido..." class="py-16" />
            <p v-else-if="playbackError" class="rounded-lg bg-red-50 p-4 text-sm text-red-700">{{ playbackError }}</p>
            <p v-else-if="contextPlayback && contextPlayback.deliverymen.every(item => item.points.length === 0)" class="rounded-lg bg-gray-50 p-5 text-sm text-gray-600">No hay puntos GPS en este rango.</p>
            <DeliveryRoutePlayback v-else-if="contextPlayback" :data="contextPlayback" :stay-context="detail.stayContext" :incident-start="new Date(detail.startedAt).getTime()" :incident-end="contextIncidentEnd" :evidence-point-ids="evidencePointIds" />
          </div>
          <DeliveryIncidentEvidenceMap v-else
            :locations="detail.locations" :center-latitude="detail.centerLatitude"
            :center-longitude="detail.centerLongitude" :radius-meters="detail.radiusMeters"
            :stay="contextIncidentStay" :review-orders="detail.stayContext?.orders" :started-at="detail.startedAt" :ended-at="detail.stayContext?.endedAt ?? detail.endedAt"
            :is-active="detail.isActive" :duration-seconds="detail.durationSeconds" :point-count="detail.pointCount"
            :branch-name="detail.branchName" :distance-to-branch-meters="detail.distanceToBranchMeters"
            :distance-to-order-meters="detail.distanceToOrderMeters" :order-id="detail.orderId"
            :order-address="detail.orderAddress"
            :show-stay-radius="detail.incidentType === 'stay'" :order-latitude="detail.orderLatitude"
            :order-longitude="detail.orderLongitude" />
        </section>

        <section>
          <h3 class="mb-3 text-base font-semibold text-gray-900">Detalle de ubicaciones</h3>
          <div class="max-h-72 overflow-auto rounded-xl border border-gray-200" @scroll.passive="showMoreLocations">
            <table class="min-w-full divide-y divide-gray-200 text-xs">
              <thead class="sticky top-0 bg-gray-50 text-left text-gray-500"><tr><th class="px-3 py-2">Hora real</th><th class="px-3 py-2">Punto</th><th class="px-3 py-2">Precisión</th><th class="px-3 py-2">GPS</th><th class="px-3 py-2">Internet</th><th class="px-3 py-2">Batería</th><th class="px-3 py-2">Modo</th></tr></thead>
              <tbody class="divide-y divide-gray-100">
                <tr v-for="(point, index) in locationRows" :key="point.sourceLocationId">
                  <td class="whitespace-nowrap px-3 py-2">{{ formatDateTime(point.recordedAt) }}</td>
                  <td class="px-3 py-2">
                    <BaseBadge :variant="point.isCorePoint ? 'info' : 'secondary'" size="sm">{{ evidencePointLabel(detail, index) }}</BaseBadge>
                    <a :href="mapUrl(point.latitude, point.longitude)" target="_blank" rel="noopener noreferrer" class="ml-2 font-semibold text-emerald-700 hover:underline">Ver mapa</a>
                  </td>
                  <td class="px-3 py-2">{{ formatNullableMeters(point.accuracyMeters) }}</td>
                  <td class="px-3 py-2">{{ booleanLabel(point.gpsEnabled) }}</td>
                  <td class="px-3 py-2">{{ booleanLabel(point.internetAvailable) }}</td>
                  <td class="px-3 py-2">{{ point.batteryLevelPercent == null ? '—' : `${point.batteryLevelPercent}%` }}</td>
                  <td class="px-3 py-2">{{ trackingModeLabel(point.trackingMode) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section>
          <h3 class="mb-3 text-base font-semibold text-gray-900">Eventos del dispositivo</h3>
          <p v-if="detail.deviceEvents.length === 0" class="rounded-xl bg-gray-50 p-4 text-sm text-gray-500">No se registraron eventos técnicos durante este periodo.</p>
          <div v-else class="space-y-2">
            <div v-for="event in detail.deviceEvents" :key="event.sourceDeviceEventId" class="flex flex-col gap-1 rounded-xl border border-gray-200 p-3 text-sm sm:flex-row sm:items-center sm:justify-between">
              <div><p class="font-medium text-gray-900">{{ trackingEventLabel(event) }}</p><p v-if="event.details" class="text-xs text-gray-500">{{ event.details }}</p><p v-if="event.offlineLocationCount" class="text-xs text-gray-500">{{ event.offlineLocationCount }} ubicaciones recuperadas<span v-if="event.offlineStartedAt && event.offlineEndedAt"> · {{ formatDuration(Math.round((new Date(event.offlineEndedAt).getTime() - new Date(event.offlineStartedAt).getTime()) / 1000)) }}</span></p></div>
              <span class="text-xs text-gray-500">{{ formatDateTime(event.recordedAt) }}</span>
            </div>
          </div>
        </section>

        <section class="rounded-2xl border border-gray-200 bg-gray-50 p-4 sm:p-5">
          <h3 class="text-base font-semibold text-gray-900">Decisión administrativa</h3>
          <p class="mt-1 text-xs text-gray-500">{{ detail.disciplinaryCaseId ? 'La revisión del seguimiento se guarda por separado. Los descargos y la decisión se registran en el expediente.' : 'La clasificación automática se conserva al guardar la revisión.' }}</p>
          <div class="mt-4 grid gap-4 sm:grid-cols-2">
            <label class="text-sm font-medium text-gray-700">Estado de revisión
              <select v-model="reviewForm.reviewStatus" class="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm">
                <option v-for="option in reviewStatusOptions.filter(o => !disciplineAccess.enabled || o.value !== 'referred_to_disciplinary_process' || detail?.reviewStatus === o.value)" :key="option.value" :value="option.value">{{ detail.disciplinaryCaseId && option.value === 'pending' ? 'En expediente' : option.label }}</option>
              </select>
            </label>
            <label v-if="detail.incidentType === 'stay'" class="text-sm font-medium text-gray-700">Clasificación final
              <select v-model="reviewForm.finalClassification" class="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm">
                <option :value="null">Sin definir</option>
                <option v-for="option in classificationOptions" :key="option.value" :value="option.value">{{ option.label }}</option>
              </select>
            </label>
          </div>
          <label class="mt-4 block text-sm font-medium text-gray-700">Explicación del domiciliario
            <textarea v-model="reviewForm.deliverymanExplanation" maxlength="2000" rows="3" class="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm" placeholder="Registrar la explicación recibida, sin interpretarla." />
          </label>
          <label class="mt-4 block text-sm font-medium text-gray-700">Observaciones del administrador
            <textarea v-model="reviewForm.adminNotes" maxlength="2000" rows="3" class="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm" placeholder="Contexto y hechos considerados para la decisión." />
          </label>
          <div class="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p class="text-xs text-gray-500">{{ detail.reviewedAt ? `Última revisión: ${formatDateTime(detail.reviewedAt)} por ${detail.reviewedByUserName || 'usuario administrativo'}` : detail.disciplinaryCaseId ? 'Incidente vinculado al expediente.' : 'Aún no ha sido revisado.' }}</p>
            <router-link v-if="disciplineAccess.staff && (detail.disciplinaryCaseId || (!detail.evidenceRetracted && detail.reviewStatus !== 'referred_to_disciplinary_process'))" class="font-semibold text-emerald-800" :to="caseRoute(detail)">{{ detail.disciplinaryCaseId ? 'Abrir expediente' : 'Preparar expediente' }}</router-link>
            <BaseButton :loading="saving" @click="saveReview">Guardar revisión</BaseButton>
          </div>
        </section>
      </div>
    </BaseDialog>

    <BaseDialog v-model="explorerOpen" title="Explorar recorridos" size="6xl">
      <div class="space-y-4">
        <div class="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          <label v-if="authStore.isSuperadmin" class="text-sm font-medium text-gray-700">Sucursal
            <select v-model="explorerBranchId" class="mt-1.5 w-full rounded-lg border border-gray-300 px-3 py-2.5">
              <option value="">Selecciona una sucursal</option>
              <option v-for="branch in branches" :key="branch.id" :value="String(branch.id)">{{ branch.name }}</option>
            </select>
          </label>
          <BaseInput v-model="explorerFrom" label="Desde (hora Colombia)" type="datetime-local" />
          <BaseInput v-model="explorerTo" label="Hasta (hora Colombia)" type="datetime-local" />
          <div class="flex items-end gap-2">
            <BaseButton :loading="explorerLoading" @click="loadExplorerPlayback()">Cargar recorrido</BaseButton>
            <BaseButton variant="outline" @click="clearExplorer">Limpiar</BaseButton>
          </div>
        </div>
        <div>
          <div class="mb-2 flex items-center justify-between"><p class="text-sm font-medium text-gray-700">Domiciliarios</p><span class="text-xs text-gray-500">{{ explorerSelectedIds.length }} seleccionados</span></div>
          <BaseLoading v-if="deliverymenLoading" text="Cargando domiciliarios..." class="py-6" />
          <div v-else class="flex max-h-36 flex-wrap gap-2 overflow-auto rounded-xl border border-gray-200 p-3">
            <label v-for="deliveryman in explorerDeliverymen" :key="deliveryman.id" class="flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm">
              <input v-model="explorerSelectedIds" type="checkbox" :value="deliveryman.id" class="accent-emerald-600" />
              {{ deliveryman.name }}
            </label>
            <span v-if="!explorerDeliverymen.length" class="text-sm text-gray-500">No hay domiciliarios disponibles.</span>
          </div>
        </div>
        <p v-if="explorerError" class="rounded-lg bg-red-50 p-4 text-sm text-red-700">{{ explorerError }}</p>
        <p v-else-if="!explorerPlayback" class="rounded-xl bg-gray-50 p-10 text-center text-sm text-gray-600">Selecciona un rango y uno o varios domiciliarios para reproducir sus recorridos.</p>
        <p v-else-if="explorerPlayback.deliverymen.every(item => item.points.length === 0)" class="rounded-xl bg-gray-50 p-10 text-center text-sm text-gray-600">No se encontraron puntos GPS en el rango seleccionado.</p>
        <DeliveryRoutePlayback v-else :data="explorerPlayback" />
      </div>
    </BaseDialog>
  </div>
  </div>
</template>

<script setup lang="ts">
import { createLatestRead } from '@/helpers/latestRead'
import { computed, defineComponent, h, onMounted, onUnmounted, reactive, ref, shallowRef, watch } from 'vue'
import { trackingEventLabel } from '@/utils/trackingEvidence'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseCard from '@/components/ui/BaseCard.vue'
import BaseDialog from '@/components/ui/BaseDialog.vue'
import BaseLoading from '@/components/ui/BaseLoading.vue'
import BaseInput from '@/components/ui/BaseInput.vue'
import BasePagination from '@/components/ui/BasePaginatiopn.vue'
import BaseYmdDateRangePicker from '@/components/ui/BaseYmdDateRangePicker.vue'
import DeliveryStaySummary from '@/components/delivery/DeliveryStaySummary.vue'
import DeliveryIncidentEvidenceMap from '@/components/delivery/DeliveryIncidentEvidenceMap.vue'
import DeliveryRoutePlayback from '@/components/delivery/DeliveryRoutePlayback.vue'
import { ArrowPathIcon, ClipboardDocumentCheckIcon, FunnelIcon, MagnifyingGlassIcon, MapIcon, PlayIcon } from '@heroicons/vue/24/outline'
import { useAuthStore } from '@/store/auth'
import { branchApi } from '@/services/MainAPI/branchApi'
import { useToast } from '@/composables/useToast'
import { userApi } from '@/services/MainAPI/userApi'
import { preloadDeliveryMap, calculateIncidentPlaybackRange, colombiaDateTimeLocalToIso, formatStayDuration, isoToColombiaDateTimeLocal } from '@/composables/useDeliveryRoutePlayback'
import { defaultBusinessCalendar } from '@/utils/datetime'
import {
  deliveryTrackingIncidentsApi,
  type DeliveryIncidentReviewStatus,
  type DeliveryStayClassification,
  type DeliveryTrackingIncidentDetail,
  type DeliveryTrackingIncidentFilterOptions,
  type DeliveryTrackingIncidentListItem,
  type DeliveryTrackingIncidentType,
  type DeliveryPlaybackResponse,
} from '@/services/MainAPI/deliveryTrackingIncidentsApi'

const Fact = defineComponent({
  props: { label: { type: String, required: true }, value: { type: String, required: true } },
  setup: props => () => h('div', { class: 'rounded-xl border border-gray-100 bg-white p-3' }, [
    h('p', { class: 'text-xs text-gray-500' }, props.label),
    h('p', { class: 'mt-1 text-sm font-semibold text-gray-900' }, props.value),
  ]),
})

import { useRoute } from 'vue-router'
import { disciplinaryLabels, useDisciplineAccess } from '@/services/MainAPI/discipline'
const route = useRoute()
function caseLabel(item: Pick<DeliveryTrackingIncidentDetail, 'disciplinaryState'>) {
  return 'Expediente · ' + (disciplinaryLabels[item.disciplinaryState ?? ''] ?? 'Vinculado')
}
function caseRoute(item: Pick<DeliveryTrackingIncidentDetail, 'disciplinaryCaseId' | 'id' | 'branchId'>) {
  const query = item.disciplinaryCaseId ? { caseId: item.disciplinaryCaseId } : { incident: item.id }
  return { path: '/faltas', query: { ...query, branch: item.branchId } }
}
const disciplineAccess = useDisciplineAccess()
const authStore = useAuthStore()
const toast = useToast()
const items = ref<DeliveryTrackingIncidentListItem[]>([])
const branches = ref<Array<{ id: number; name: string }>>([])
const loading = ref(false)
const loadError = ref('')
const page = ref(1)
const pageSize = 20
const totalCount = ref(0)
const branchId = ref('')
const deliverymanId = ref('')
const incidentType = ref<DeliveryTrackingIncidentType | ''>('')
const filterOptions = ref<DeliveryTrackingIncidentFilterOptions>({ deliverymen: [], typesByDeliveryman: [] })
const filterOptionsLoading = ref(false)
const filterOptionsError = ref('')
const reviewStatus = ref<DeliveryIncidentReviewStatus | 'with_case' | ''>(route.query.incident ? 'with_case' : 'pending')
const toDate = ref(defaultBusinessCalendar.todayYmd())
const fromDate = ref(defaultBusinessCalendar.formatYmd(defaultBusinessCalendar.addZonedDays(Date.now(), -6)))
const detailOpen = ref(false)
const detailLoading = ref(false)
const detail = shallowRef<DeliveryTrackingIncidentDetail | null>(null)
const evidencePointIds = computed(() => detail.value?.locations.map(point => point.sourceLocationId))
const visibleRows = ref(60)
const locationRows = computed(() => detail.value?.locations.slice(0, visibleRows.value))
function showMoreLocations(event: Event) {
  const table = event.currentTarget as HTMLElement
  if (table.scrollHeight - table.scrollTop - table.clientHeight < 150 && visibleRows.value < (detail.value?.locations.length ?? 0))
    visibleRows.value += 60
}
const dispatchLabel = ref('')
const states: Record<string,string> = { pending: 'En cola', sending: 'Enviando', accepted: 'Aceptado por WhatsApp', delivered: 'Entregado', failed: 'Envío fallido', unverified: 'Falta verificar el número o el remitente', uncertain: 'Entrega sin confirmar', revoked: 'Revocado' }
watch(() => detail.value, async (current, _, cleanup) => {
  dispatchLabel.value = ''
  if (current?.reviewStatus !== 'referred_to_disciplinary_process') return
  const request = new AbortController()
  cleanup(() => request.abort())
  try {
    const info = await deliveryTrackingIncidentsApi.get<{state:string,expiresAt:string,retracted:boolean}>(`/delivery-tracking-incidents/${current.id}/dispatch`, {signal:request.signal})
    if (!request.signal.aborted) dispatchLabel.value = info.retracted ? 'Acceso retirado' : Date.parse(info.expiresAt) <= Date.now() ? 'Acceso vencido' :
      `${states[info.state] ?? 'Pendiente'} · Vence ${new Date(info.expiresAt).toLocaleString('es-CO', {timeZone:'America/Bogota'})}`
  } catch { if (!request.signal.aborted) dispatchLabel.value = 'Sin confirmación de envío' }
})
const saving = ref(false)
const mapMode = ref<'playback' | 'evidence'>('playback')
const contextFrom = ref('')
const contextTo = ref('')
const contextPlayback = shallowRef<DeliveryPlaybackResponse | null>(null)
const playbackLoading = ref(false)
const playbackError = ref('')
const contextRecoveryMissing = ref(false)
const contextIncidentEnd = computed(() => detail.value ? calculateIncidentPlaybackRange(detail.value).recoveryAt : null)
const contextIncidentStay = computed(() => {
  if (!detail.value || detail.value.incidentType !== 'stay') return null
  return contextPlayback.value?.deliverymen[0]?.stays.find(stay =>
    stay.workSessionId === detail.value!.workSessionId
    && Math.abs(new Date(stay.startedAt).getTime() - new Date(detail.value!.startedAt).getTime()) < 1_000) || null
})
const lastKnownLocation = computed(() => detail.value?.locations.filter(point => new Date(point.recordedAt).getTime() <= new Date(detail.value!.startedAt).getTime()).sort((a, b) => Date.parse(b.recordedAt) - Date.parse(a.recordedAt))[0] ?? null)
const contextLiveFollow = ref(false)
const explorerLiveFollow = ref(false)
let liveRefreshTimer: number | null = null
let liveRefreshRunning = false
const explorerOpen = ref(false)
const explorerBranchId = ref('')
const explorerFrom = ref('')
const explorerTo = ref('')
const explorerSelectedIds = ref<number[]>([])
const explorerDeliverymen = ref<Array<{ id: number; name: string }>>([])
const deliverymenLoading = ref(false)
const explorerLoading = ref(false)
const explorerError = ref('')
const explorerPlayback = shallowRef<DeliveryPlaybackResponse | null>(null)
const reviewForm = reactive({
  reviewStatus: 'pending' as DeliveryIncidentReviewStatus,
  finalClassification: null as DeliveryStayClassification | null,
  adminNotes: '',
  deliverymanExplanation: '',
})

const reviewStatusOptions: Array<{ value: DeliveryIncidentReviewStatus; label: string }> = [
  { value: 'pending', label: 'Pendiente' },
  { value: 'justified', label: 'Justificado' },
  { value: 'not_justified', label: 'No justificado' },
  { value: 'gps_error', label: 'Error de GPS' },
  { value: 'technical_failure', label: 'Falla técnica' },
  { value: 'closed_without_action', label: 'Cerrado sin acción' },
  { value: 'referred_to_disciplinary_process', label: 'Remitido a proceso disciplinario' },
]
const incidentTypeOptions: Array<{ value: DeliveryTrackingIncidentType; label: string }> = [
  { value: 'stay', label: 'Permanencia' },
  { value: 'tracking_interruption', label: 'Interrupción de seguimiento' },
  { value: 'location_disabled', label: 'Ubicación apagada' },
  { value: 'route_deviation', label: 'Desviación de ruta' },
]
const availableIncidentTypes = computed(() => incidentTypeOptions.filter(option =>
  filterOptions.value.typesByDeliveryman.some(entry =>
    entry.incidentType === option.value
    && (!deliverymanId.value || entry.deliverymanId === Number(deliverymanId.value))
  )
))

const classificationOptions: Array<{ value: DeliveryStayClassification; label: string }> = [
  { value: 'branch', label: 'Sucursal' },
  { value: 'order_destination', label: 'Destino del pedido' },
  { value: 'authorized_place', label: 'Lugar autorizado' },
  { value: 'traffic_or_route', label: 'Tráfico o espera en ruta' },
  { value: 'unexpected_place', label: 'Lugar no esperado' },
  { value: 'gps_unreliable', label: 'GPS no confiable' },
  { value: 'pending_review', label: 'Pendiente de revisión' },
]

async function loadBranches() {
  if (!authStore.isSuperadmin) return
  const response = await branchApi.getBranches({ Page: 1, PageSize: 200, SortBy: 'name', SortOrder: 'asc' })
  branches.value = response.data.items.map(branch => ({ id: branch.id, name: branch.name }))
}

function parseYmd(value: string): Date {
  const [year, month, day] = value.split('-').map(Number)
  return defaultBusinessCalendar.zonedDayFromPickerLocalDate(new Date(year, month - 1, day))
}

function colombiaDateStart(value: string): string | undefined {
  return value ? defaultBusinessCalendar.startOfZonedDayAsDate(parseYmd(value)).toISOString() : undefined
}

function colombiaDayAfter(value: string): string | undefined {
  return value ? defaultBusinessCalendar.addZonedDays(parseYmd(value), 1).toISOString() : undefined
}

const filterOptionsRead = createLatestRead()
async function loadFilterOptions() {
  const request = filterOptionsRead.begin()
  filterOptionsLoading.value = true
  filterOptionsError.value = ''
  try {
    const response = await deliveryTrackingIncidentsApi.getFilterOptions({
      branchId: branchId.value ? Number(branchId.value) : undefined,
      reviewStatus: reviewStatus.value || undefined,
      from: colombiaDateStart(fromDate.value),
      to: colombiaDayAfter(toDate.value),
    }, request.signal)
    if (!request.isCurrent()) return
    filterOptions.value = response.data
    if (deliverymanId.value && !response.data.deliverymen.some(x => String(x.id) === deliverymanId.value))
      deliverymanId.value = ''
    if (incidentType.value && !availableIncidentTypes.value.some(x => x.value === incidentType.value))
      incidentType.value = ''
  } catch (error: any) {
    if (!request.isCurrent()) return
    filterOptions.value = { deliverymen: [], typesByDeliveryman: [] }
    filterOptionsError.value = error.message || 'No fue posible cargar los filtros disponibles.'
  } finally {
    if (request.isCurrent()) filterOptionsLoading.value = false
  }
}

const deliverymenRead = createLatestRead()
const listRead = createLatestRead(), detailRead = createLatestRead(), contextRead = createLatestRead(), explorerRead = createLatestRead()
async function loadIncidents() {
  const request = listRead.begin()
  loading.value = true
  loadError.value = ''
  try {
    const response = await deliveryTrackingIncidentsApi.getAll({
      branchId: branchId.value ? Number(branchId.value) : undefined,
      deliverymanId: deliverymanId.value ? Number(deliverymanId.value) : undefined,
      incidentType: incidentType.value || undefined,
      reviewStatus: reviewStatus.value || undefined,
      from: colombiaDateStart(fromDate.value),
      to: colombiaDayAfter(toDate.value),
      page: page.value,
      pageSize,
    }, request.signal)
    if (!request.isCurrent()) return
    items.value = response.data.items
    totalCount.value = response.data.totalCount
  } catch (error: any) {
    if (!request.isCurrent()) return
    loadError.value = error.message || 'No fue posible cargar los incidentes.'
  } finally {
    if (request.isCurrent()) loading.value = false
  }
}

function applyFilters() {
  page.value = 1
  void loadIncidents()
}

function changePage(value: number) {
  page.value = value
  void loadIncidents()
}

async function openDetail(id: number) {
  preloadDeliveryMap()
  visibleRows.value = 60
  const request = detailRead.begin()
  contextRead.invalidate()
  detailOpen.value = true
  detailLoading.value = true
  detail.value = null
  try {
    const response = await deliveryTrackingIncidentsApi.getById(id, request.signal)
    if (!request.isCurrent()) return
    detail.value = response.data
    hydrateReviewForm(response.data)
    mapMode.value = response.data.stayContext && !response.data.isActive ? 'evidence' : 'playback'
    contextPlayback.value = null
    contextLiveFollow.value = false
    const range = calculateIncidentPlaybackRange(response.data)
    contextFrom.value = isoToColombiaDateTimeLocal(range.from)
    contextTo.value = isoToColombiaDateTimeLocal(range.to)
    contextRecoveryMissing.value = range.recoveryMissing
    if (mapMode.value === 'playback') void loadContextPlayback()
  } catch (error: any) {
    if (!request.isCurrent()) return
    detailOpen.value = false
    toast.error('No se pudo cargar el incidente', error.message)
  } finally {
    if (request.isCurrent()) detailLoading.value = false
  }
}

function showPlayback() {
  mapMode.value = 'playback'
  if (!contextPlayback.value && !playbackLoading.value) void loadContextPlayback()
}

async function loadContextPlayback(silent = false, toOverride?: string) {
  if (!detail.value) return
  if (!silent) {
    playbackLoading.value = true
    playbackError.value = ''
    contextPlayback.value = null
  }
  const request = contextRead.begin()
  try {
    const response = await deliveryTrackingIncidentsApi.getPlayback({
      deliverymanIds: [detail.value.deliverymanId],
      from: colombiaDateTimeLocalToIso(contextFrom.value),
      to: toOverride || colombiaDateTimeLocalToIso(contextTo.value),
      branchId: detail.value.branchId,
    }, request.signal)
    if (!request.isCurrent()) return
    contextPlayback.value = response.data
    const range = calculateIncidentPlaybackRange(
      detail.value,
      response.data.deliverymen[0]?.events || [],
      response.data.deliverymen[0]?.points || [],
    )
    contextRecoveryMissing.value = range.recoveryMissing
    contextLiveFollow.value = detail.value.isActive
      && Math.abs(new Date(toOverride || colombiaDateTimeLocalToIso(contextTo.value)).getTime() - Date.now()) < 90_000
    updateLiveRefreshTimer()
  } catch (error: any) {
    if (!request.isCurrent()) return
    if (!silent) playbackError.value = error.message || 'No fue posible cargar el recorrido.'
  } finally {
    if (request.isCurrent()) playbackLoading.value = false
  }
}

function openExplorer() {
  preloadDeliveryMap()
  explorerOpen.value = true
  clearExplorer()
  if (!authStore.isSuperadmin) {
    explorerBranchId.value = String(authStore.branchId || '')
    void loadExplorerDeliverymen()
  }
}

async function loadExplorerDeliverymen() {
  const request = deliverymenRead.begin()
  const selectedBranch = Number(explorerBranchId.value || authStore.branchId)
  explorerDeliverymen.value = []
  explorerSelectedIds.value = []
  explorerPlayback.value = null
  if (!selectedBranch) return
  deliverymenLoading.value = true
  try {
    const pageSize = 100
    let page = 1
    let totalPages = 1
    const values: Array<{ id: number; name: string }> = []
    do {
      const response = await userApi.getUsers({ branchId: selectedBranch, role: 'Deliveryman', active: true, page, pageSize })
      values.push(...response.items.map(user => ({ id: user.id, name: user.name })))
      totalPages = response.totalPages
      page++
    } while (page <= totalPages)
    if (!request.isCurrent()) return
    explorerDeliverymen.value = values
  } catch (error: any) {
    if (request.isCurrent()) explorerError.value = error.message || 'No fue posible cargar los domiciliarios.'
  } finally {
    if (request.isCurrent()) deliverymenLoading.value = false
  }
}

async function loadExplorerPlayback(silent = false, toOverride?: string) {
  if (!silent) explorerError.value = ''
  if (!explorerFrom.value || !explorerTo.value || !explorerSelectedIds.value.length) {
    explorerError.value = 'Selecciona el rango y al menos un domiciliario.'
    return
  }
  if (!silent) {
    explorerLoading.value = true
    explorerPlayback.value = null
  }
  const request = explorerRead.begin()
  try {
    const response = await deliveryTrackingIncidentsApi.getPlayback({
      deliverymanIds: explorerSelectedIds.value,
      from: colombiaDateTimeLocalToIso(explorerFrom.value),
      to: toOverride || colombiaDateTimeLocalToIso(explorerTo.value),
      branchId: Number(explorerBranchId.value || authStore.branchId),
    }, request.signal)
    if (!request.isCurrent()) return
    explorerPlayback.value = response.data
    explorerLiveFollow.value = response.data.deliverymen.some(item => item.stays.some(stay => stay.isActive))
      && Math.abs(new Date(toOverride || colombiaDateTimeLocalToIso(explorerTo.value)).getTime() - Date.now()) < 90_000
    updateLiveRefreshTimer()
  } catch (error: any) {
    if (!request.isCurrent()) return
    if (!silent) explorerError.value = error.message || 'No fue posible cargar el recorrido.'
  } finally {
    if (request.isCurrent()) explorerLoading.value = false
  }
}

function canExtendLiveRange(from: string) {
  return Date.now() - new Date(colombiaDateTimeLocalToIso(from)).getTime() < 24 * 60 * 60 * 1000 - 30_000
}

async function refreshLiveMaps() {
  if (liveRefreshRunning || document.visibilityState === 'hidden' || !navigator.onLine) return
  liveRefreshRunning = true
  try {
    if (detailOpen.value && detail.value?.isActive && contextLiveFollow.value) {
      if (!canExtendLiveRange(contextFrom.value)) {
        contextLiveFollow.value = false
      } else {
        const incidentId = detail.value.id
        const response = await deliveryTrackingIncidentsApi.getById(incidentId)
        if (!detailOpen.value || detail.value?.id !== incidentId) return
        detail.value = response.data
        contextTo.value = isoToColombiaDateTimeLocal(Date.now())
        await loadContextPlayback(true, new Date().toISOString())
      }
    }
    if (explorerOpen.value && explorerLiveFollow.value && explorerPlayback.value) {
      if (!canExtendLiveRange(explorerFrom.value)) {
        explorerLiveFollow.value = false
      } else {
        explorerTo.value = isoToColombiaDateTimeLocal(Date.now())
        await loadExplorerPlayback(true, new Date().toISOString())
      }
    }
  } catch {
  } finally {
    liveRefreshRunning = false
    updateLiveRefreshTimer()
  }
}

function updateLiveRefreshTimer() {
  const shouldRefresh = (detailOpen.value && contextLiveFollow.value)
    || (explorerOpen.value && explorerLiveFollow.value)
  if (shouldRefresh && liveRefreshTimer == null)
    liveRefreshTimer = window.setInterval(() => { void refreshLiveMaps() }, 30_000)
  else if (!shouldRefresh && liveRefreshTimer != null) {
    window.clearInterval(liveRefreshTimer)
    liveRefreshTimer = null
  }
}

function clearExplorer() {
  explorerFrom.value = ''
  explorerTo.value = ''
  explorerSelectedIds.value = []
  explorerPlayback.value = null
  explorerError.value = ''
  explorerLiveFollow.value = false
  updateLiveRefreshTimer()
  if (authStore.isSuperadmin) {
    explorerBranchId.value = ''
    explorerDeliverymen.value = []
  }
}

function hydrateReviewForm(value: DeliveryTrackingIncidentDetail) {
  reviewForm.reviewStatus = value.reviewStatus
  reviewForm.finalClassification = value.finalClassification
  reviewForm.adminNotes = value.adminNotes || ''
  reviewForm.deliverymanExplanation = value.deliverymanExplanation || ''
}

async function saveReview() {
  if (!detail.value) return
  saving.value = true
  try {
    const response = await deliveryTrackingIncidentsApi.review(detail.value.id, {
      reviewStatus: reviewForm.reviewStatus,
      finalClassification: reviewForm.finalClassification,
      adminNotes: reviewForm.adminNotes.trim() || null,
      deliverymanExplanation: reviewForm.deliverymanExplanation.trim() || null,
    })
    const saved = response.data
    const itemIndex = items.value.findIndex(item => item.id === saved.id)
    if (itemIndex >= 0) {
      const matches = reviewStatus.value === 'with_case'
        ? Boolean(saved.disciplinaryCaseId)
        : !reviewStatus.value || (saved.reviewStatus === reviewStatus.value && !(reviewStatus.value === 'pending' && saved.disciplinaryCaseId))
      if (!matches) {
        items.value.splice(itemIndex, 1)
        totalCount.value = Math.max(0, totalCount.value - 1)
      } else {
        items.value[itemIndex] = {
          ...items.value[itemIndex],
          reviewStatus: saved.reviewStatus,
          finalClassification: saved.finalClassification,
        }
      }
    }
    detail.value = saved
    window.dispatchEvent(new Event('delivery-review-saved'))
    hydrateReviewForm(saved)
    detailOpen.value = false
    toast.success('Revisión guardada', 5000)
    void loadIncidents()
  } catch (error: any) {
    toast.error('No se pudo guardar la revisión', error.message)
  } finally {
    saving.value = false
  }
}

const dateFormatter = new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Bogota' })
function formatDateTime(value: string) {
  return dateFormatter.format(new Date(value))
}
function formatDuration(seconds: number) { return formatStayDuration(seconds) }
function formatMeters(value: number) { return value >= 1000 ? `${(value / 1000).toFixed(1)} km` : `${Math.round(value)} m` }
function formatNullableMeters(value: number | null) { return value == null ? 'No disponible' : formatMeters(value) }
function booleanLabel(value: boolean | null) { return value == null ? 'Sin dato' : value ? 'Sí' : 'No' }
function stateLabel(name: string, value: boolean | null) { return `${name}: ${value == null ? 'sin dato' : value ? 'activo' : 'inactivo'}` }
function classificationLabel(value: DeliveryStayClassification | null) { return classificationOptions.find(option => option.value === value)?.label || 'Sin clasificación' }
function incidentTypeLabel(value: DeliveryTrackingIncidentListItem['incidentType']) { return ({ stay: 'Permanencia', route_deviation: 'Desviación de ruta', location_disabled: 'Ubicación apagada', tracking_interruption: 'Interrupción de seguimiento' } as const)[value] }
function interruptionCauseLabel(value: DeliveryTrackingIncidentDetail['interruptionCause']) { return ({ gps_disabled: 'GPS apagado.', location_permission_revoked: 'Permiso de ubicación retirado.', airplane_mode_enabled: 'Modo avión activado.', app_or_tracking_service_stopped: 'La app o el servicio de seguimiento fue detenido.', wifi_disabled: 'Wi-Fi desactivado; no demuestra pérdida de Internet.', connectivity_interruption: 'Interrupción de comunicación; no demuestra falta de Internet.', device_restarted: 'Dispositivo reiniciado.', not_determined: 'La causa exacta no puede determinarse con la evidencia disponible.' } as const)[value || 'not_determined'] }
function interruptionCertaintyLabel(value: DeliveryTrackingIncidentDetail['interruptionCertainty']) { return ({ confirmed_by_device: 'Estado reportado por el dispositivo; revisar contexto', technical_evidence: 'Causa sustentada por evidencia técnica', not_determined: 'Causa no determinable' } as const)[value || 'not_determined'] }
function evidencePointLabel(incident: DeliveryTrackingIncidentDetail, index: number) {
  if (incident.incidentType !== 'location_disabled') return incident.locations[index]?.isCorePoint ? 'Permanencia' : 'Margen'
  return index === 0 ? 'Antes del apagado' : 'Después de encender'
}
function mapUrl(latitude: number, longitude: number) { return `https://www.google.com/maps?q=${latitude},${longitude}` }
function reviewStatusLabel(value: DeliveryIncidentReviewStatus) { return reviewStatusOptions.find(option => option.value === value)?.label || value }
function reviewVariant(value: DeliveryIncidentReviewStatus): 'warning' | 'success' | 'danger' | 'info' | 'secondary' { if (value === 'pending') return 'warning'; if (value === 'justified' || value === 'closed_without_action') return 'success'; if (value === 'not_justified' || value === 'referred_to_disciplinary_process') return 'danger'; if (value === 'gps_error' || value === 'technical_failure') return 'info'; return 'secondary' }
function trackingModeLabel(value: string | null) { return ({ light: 'Registro anterior', active_delivery: 'Seguimiento de jornada', offline: 'Pendiente de sincronización', stopped: 'Detenido' } as Record<string, string>)[value || ''] || 'Sin dato' }
function orderStatusLabel(value: string | null) { return ({ OnTheWay: 'En camino', Delivered: 'Entregado', Ready: 'Listo' } as Record<string, string>)[value || ''] || value || 'Sin dato' }


onMounted(async () => {
  const incidentId = Number(route.query.incident)
  if (Number.isSafeInteger(incidentId) && incidentId > 0) void openDetail(incidentId)
  await Promise.all([
    loadBranches().catch((error: any) => toast.error('No se pudieron cargar las sucursales', error.message)),
    loadFilterOptions(),
    loadIncidents(),
  ])
})

onUnmounted(() => {
  filterOptionsRead.invalidate(); deliverymenRead.invalidate(); listRead.invalidate(); detailRead.invalidate(); contextRead.invalidate(); explorerRead.invalidate()
  if (liveRefreshTimer != null) window.clearInterval(liveRefreshTimer)
})

watch(detailOpen, value => {
  if (!value) { contextLiveFollow.value = false; detailRead.invalidate(); contextRead.invalidate(); playbackLoading.value = false; detailLoading.value = false }
  updateLiveRefreshTimer()
})

watch(explorerOpen, value => {
  if (!value) { explorerLiveFollow.value = false; explorerRead.invalidate(); explorerLoading.value = false }
  updateLiveRefreshTimer()
})

watch(branchId, () => {
  deliverymanId.value = ''
  incidentType.value = ''
  void loadFilterOptions()
})

watch(deliverymanId, () => {
  incidentType.value = ''
})

watch([reviewStatus, fromDate, toDate], () => {
  void loadFilterOptions()
})

watch(explorerBranchId, () => {
  if (authStore.isSuperadmin && explorerOpen.value) void loadExplorerDeliverymen()
})
</script>
