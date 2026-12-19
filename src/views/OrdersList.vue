<template>
    <div class="contents">
        <div class="orders-workspace flex h-full min-h-0 w-full flex-col gap-6">
            <BaseAlert v-if="authStore.isSuperadmin && outlookCredentialWarning" role="alert"
                :type="outlookCredentialWarning.expired ? 'error' : 'warning'">
                <div class="min-w-0">
                    <strong>{{ outlookCredentialWarning.expired ? 'La credencial de Outlook venció' : 'La credencial de Outlook vence pronto' }}.</strong>
                    {{ defaultBusinessCalendar.formatDateLong(outlookCredentialWarning.expiresAtUtc) }}.
                    Renueva la credencial en Microsoft Entra y actualiza su valor y vencimiento en Railway.
                </div>
            </BaseAlert>
            <BaseAlert v-if="authStore.isSuperadmin && outlookStatus?.connected === false && !outlookCredentialWarning?.expired"
                type="info" class="flex-wrap justify-between">
                <span>Conecta el buzón de Outlook para recibir los avisos de abono del piloto.</span>
                <BaseButton size="sm" variant="outline" :disabled="connectingOutlook" @click="connectOutlook">
                    {{ connectingOutlook ? 'Abriendo Microsoft…' : 'Conectar Outlook' }}
                </BaseButton>
            </BaseAlert>
            <div v-if="remoteLoadError" role="alert" class="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                {{ remoteLoadError }}
                <BaseButton size="sm" variant="ghost" @click="retryRemoteWorkspace">Reintentar</BaseButton>
            </div>
            <div v-if="remoteBranchId" class="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900" data-test="remote-scope">
                Tomados desde esta sede · prepara y despacha <strong>{{ remoteBranchName }}</strong>.
                <span v-if="remoteOptionsLoading">Cargando medios de pago…</span>
            </div>
            <div v-if="pendingUpdates" role="status" class="flex flex-wrap items-center gap-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                Hay cambios en los pedidos. Cierra la edición y actualiza antes de continuar.
                <BaseButton size="sm" variant="outline" :disabled="hasOpenEditor" @click="refreshWorkspace">Actualizar</BaseButton>
            </div>
            <p v-if="ordersLoadError" role="alert" class="text-sm text-red-700">{{ ordersLoadError }}</p>
                <!-- ===== TAB: PEDIDOS DEL DÍA ===== -->
                <template v-if="activeTab !== 'reservations'">
                    <div class="bg-white rounded-lg shadow shrink-0">
                        <div class="p-4 border-b border-gray-200">
	                            <div class="flex flex-wrap items-end gap-3">
	                                <div class="w-[8.5rem] shrink-0">
	                                    <BaseSelect v-model="datePresetId" :options="datePresetOptions" value-key="value"
	                                        display-key="label" placeholder="Periodo"
	                                        @update:model-value="onDatePresetChange" />
	                                </div>
	                                <BaseDateRangePicker :model-value="visibleDateRange" variant="compact"
	                                    @update:model-value="onOrdersRangeChange" />
	                                <div class="w-28 sm:w-32 shrink-0">
                                    <BaseInput v-model="filters.totalQuery" type="text" inputmode="numeric"
                                        placeholder="Total (dígitos)" class="w-full" @input="onOrdersTextFilterInput" />
                                </div>
                                <div class="flex-1 min-w-[220px]">
                                    <BaseInput v-model="filters.search" placeholder="Cliente, teléfono, invitado…"
                                        @input="onOrdersTextFilterInput">
                                        <template #icon>
                                            <MagnifyingGlassIcon class="w-4 h-4" />
                                        </template>
                                    </BaseInput>
                                </div>

                                <BaseButton type="button" variant="outline" size="sm" class="shrink-0"
                                    :class="showAdvancedFilters ? 'border-emerald-500 bg-emerald-50 text-emerald-700' : ''"
                                    @click="toggleAdvancedFilters">
                                    {{ showAdvancedFilters ? 'Ocultar filtros' : 'Ver filtros avanzados' }}
                                </BaseButton>
                                <BaseButton v-if="hasActiveFilters" variant="ghost" size="sm" class="shrink-0"
                                    @click="clearFilters">
                                    <span class="inline-flex items-center gap-1">
                                        <XMarkIcon class="w-4 h-4" />
                                        Limpiar filtros
                                    </span>
                                </BaseButton>

                                <BaseButton v-if="canVerifyPayments()" type="button" variant="primary" size="sm"
                                    class="shrink-0" @click="openTransferVerificationDialog">
                                    Verificar transferencias
                                </BaseButton>

                                <div v-if="showAdvancedFilters" class="flex flex-wrap items-end gap-2">
                                    <div class="w-36 sm:w-40">
                                        <BaseSelect v-model="filters.type" :options="typeOptions" value-key="value"
                                            display-key="label" placeholder="Tipo"
                                            @update:model-value="onOrdersSelectFilterChange" />
                                    </div>
                                    <div class="w-36 sm:w-44">
                                        <BaseSelect v-model="filters.status" :options="statusOptions" value-key="value"
                                            display-key="label" placeholder="Estado"
                                            @update:model-value="onOrdersSelectFilterChange" />
                                    </div>
	                                    <div class="w-44 sm:w-52">
	                                        <BaseSelect v-model="deliveryManFilterId" :options="deliveryManFilterOptions"
	                                            value-key="value" display-key="label" placeholder="Domiciliario"
	                                            @update:model-value="onDeliveryManFilterChange" />
	                                    </div>
	                                    <div class="w-44 sm:w-52">
	                                        <BaseSelect v-model="bankFilterId" :options="bankFilterOptions" value-key="value"
	                                            display-key="label" placeholder="Banco (pagos)"
	                                            @update:model-value="onBankFilterChange" />
                                    </div>
                                    <div class="w-44 sm:w-52">
                                        <BaseSelect v-model="appFilterId" :options="appFilterOptions" value-key="value"
                                            display-key="label" placeholder="App (pagos)"
                                            @update:model-value="onAppFilterChange" />
                                    </div>
	                                    <label
	                                        class="flex items-center gap-2 text-xs text-gray-700 cursor-pointer shrink-0">
	                                        <input v-model="appUnsettledOnly" type="checkbox"
	                                            class="rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
	                                            @change="onAppUnsettledChange" />
	                                        Solo app no liquidados
	                                    </label>
	                                </div>
                            </div>
                        </div>

                        <div class="px-4 py-3 bg-gray-50 flex flex-wrap items-center justify-between gap-3">
                            <div v-if="isTransferVerificationMode"
                                class="w-full flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/80 px-3 py-1.5 text-sm text-emerald-950">
                                <span>
                                    Verificando transferencias de
                                    <strong>{{ activeTransferBankName }}</strong>
                                </span>
                                <div class="flex flex-wrap items-center gap-1.5">
                                    <div v-if="reconciliationRun" class="flex items-center gap-1" role="group"
                                        aria-label="Filtrar transferencias por estado">
                                        <button v-for="item in reconciliationFilters" :key="item.key" type="button"
                                            class="rounded-md px-2.5 py-1.5 font-semibold tabular-nums transition-colors hover:bg-emerald-100 aria-pressed:bg-emerald-200 focus-visible:outline-2 focus-visible:outline-emerald-600"
                                            :aria-pressed="reconciliationFilter === item.key"
                                            @click="setReconciliationFilter(item.key)">
                                            {{ item.count }} {{ item.label }}
                                        </button>
                                    </div>
                                    <UnassignedBankAlerts v-if="reconciliationRunKey && bankFilterId != null"
                                        :key="reconciliationRunKey" :bank-id="bankFilterId"
                                        :bank-name="activeTransferBankName ?? 'Banco'" :date="dateFilters.fromDate"
                                        :refresh-version="reconciliationRevision" :selected-id="selectedUnassignedAlert?.id"
                                        @select="filterByUnassignedAlert" />
                                    <button v-if="selectedUnassignedAlert" type="button"
                                        class="inline-flex min-h-8 items-center gap-1.5 rounded-md bg-emerald-100 px-2.5 text-xs font-semibold text-emerald-950 hover:bg-emerald-200 focus-visible:outline-2 focus-visible:outline-emerald-600"
                                        :aria-label="'Quitar filtro de ' + formatCurrency(selectedUnassignedAlert.amount)"
                                        @click="filterByUnassignedAlert(null)">
                                        {{ formatCurrency(selectedUnassignedAlert.amount) }} · {{ selectedUnassignedAlert.time }}
                                        <XMarkIcon class="size-3.5" aria-hidden="true" />
                                    </button>
                                    <span v-if="!reconciliationProgress && reconciliationRun && (!reconciliationRun.scanned || reconciliationRun.confirming)"
                                        class="px-1 text-xs" role="status">Procesando…</span>
                                </div>
                                <BaseButton v-if="reconciliationRunError" variant="ghost" size="sm" @click="refreshReconciliationRun()">
                                    Reintentar consulta del lote
                                </BaseButton>
                                <BaseButton type="button" variant="ghost" size="sm" @click="exitTransferVerificationMode">
                                    Salir de verificación
                                </BaseButton>
                            </div>
                            <div class="flex flex-wrap items-center gap-3 min-w-0">
                                <div
                                    class="flex max-w-full overflow-x-auto rounded-lg border border-gray-200 bg-white p-0.5 gap-0.5 shrink-0">
                                    <button v-for="tab in tabs" :key="tab.value" type="button"
                                        @click="switchTab(tab.value)" :class="[
                                            'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors',
                                            activeTab === tab.value
                                                ? 'bg-emerald-600 text-white shadow-sm'
                                                : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900',
                                        ]">
                                        <component :is="tab.icon" class="w-3.5 h-3.5 shrink-0" />
                                        <span class="whitespace-nowrap">{{ tab.label }}</span>
                                    </button>
                                </div>
                                <div class="text-sm text-gray-600 min-w-0">
                                    <span v-if="!loading && displayedOrders.length > 0">
                                        Mostrando <span class="font-medium">{{ displayedOrders.length }}</span>
                                        de <span class="font-medium">{{ totalCount }}</span> pedidos
                                    </span>
                                    <span v-else-if="!loading" class="text-gray-400">No hay pedidos</span>
                                    <span v-else class="text-gray-400">Cargando...</span>
                                </div>
                            </div>
                            <div class="flex items-center gap-2 shrink-0">
                                <BaseButton
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    class="shrink-0"
                                    :class="groupByRoute
                                        ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                                        : ''"
                                    @click="groupByRoute = !groupByRoute">
                                    {{ groupByRoute ? 'Ver lista plana' : 'Agrupar por ruta' }}
                                </BaseButton>
                                <BaseButton variant="secondary" size="sm" class="shrink-0" :loading="loading"
                                    @click="fetchOrders()">
                                    <ArrowPathIcon class="w-4 h-4" />
                                </BaseButton>
                            </div>
                        </div>
                    </div>

                    <div class="orders-table-panel bg-white rounded-lg shadow overflow-hidden min-h-0 min-w-0 flex flex-1 flex-col">
                        <div class="orders-table-scroll overflow-y-auto overflow-x-auto overscroll-contain min-h-0 min-w-0 flex-1">
                            <template v-if="!groupByRoute">
                                <OrdersTable :orders="displayedOrders" :loading="loading" :sort-by="sortBy"
                                    :sort-order="sortOrder" :quick-banks="quickBanks" :reconciliation-banks="reconciliationBanks"
                                    :reconciliation-mode="isTransferVerificationMode" :reconciliation-revision="reconciliationRevision"
                                    @bank-reconciliation-confirmed="refreshBankVerification"
                                    :use-order-tracking="remoteBranchId != null" :detail-query="detailQuery" @track-order="handleTrackOrder"
                                    use-whats-app-contact @open-whatsapp="handleOpenWhatsApp"
                                    enable-paid-in-store-quick-action enable-app-settle-quick-action
                                    @edit-customer="handleEditCustomer" @edit-address="handleEditAddress"
                                    @change-status="handleChangeStatus" @assign-delivery="handleAssignDelivery"
                                    @return-to-preparation="handleReturnToPreparation"
                                    @edit-type="handleEditType" @verify-bank-payment="handleVerifyBankPayment"
                                    @settle-app-payment="handleSettleAppPayment"
                                    @edit-bank-payment="handleEditBankPaymentFromList"
                                    @remove-bank-payment="handleRemoveBankPaymentFromList"
                                    @quick-bank-transfer="handleQuickBankTransfer" @add-deposit="handleOpenDeposit"
                                    @edit-reservation-deposit="handleEditReservationDepositFromList"
                                    @remove-reservation-deposit="handleRemoveReservationDepositFromList"
                                    @paid-in-store-updated="handlePaidInStoreUpdated"
                                    @edit-paid-in-store-cash="handleEditPaidInStoreFromList"
                                    @remove-paid-in-store-cash="handleRemovePaidInStoreFromList"
                                    @uncancel-order="handleOpenUncancelOrder"
                                    @sort="handleSort" />
                            </template>
                            <template v-else>
                                <div v-for="block in orderRouteBlocks" :key="block.key"
                                    class="border-b border-gray-100 last:border-b-0">
                                    <div
                                        class="px-3 py-2 bg-gray-50 text-xs font-semibold text-gray-700 flex flex-wrap gap-x-3 gap-y-1 sticky top-0 z-10 border-b border-gray-100">
                                        <span>{{ block.title }}</span>
                                        <span v-if="block.subtitle" class="font-normal text-gray-600">{{ block.subtitle }}</span>
                                    </div>
                                    <OrdersTable :orders="block.orders" :loading="loading" :sort-by="sortBy"
                                        :sort-order="sortOrder" :quick-banks="quickBanks" :reconciliation-banks="reconciliationBanks"
                                        :reconciliation-mode="isTransferVerificationMode" :reconciliation-revision="reconciliationRevision"
                                        @bank-reconciliation-confirmed="refreshBankVerification"
                                    :use-order-tracking="remoteBranchId != null" :detail-query="detailQuery" @track-order="handleTrackOrder"
                                        use-whats-app-contact @open-whatsapp="handleOpenWhatsApp"
                                        enable-paid-in-store-quick-action enable-app-settle-quick-action
                                        @edit-customer="handleEditCustomer" @edit-address="handleEditAddress"
                                        @change-status="handleChangeStatus" @assign-delivery="handleAssignDelivery"
                                        @return-to-preparation="handleReturnToPreparation"
                                        @edit-type="handleEditType" @verify-bank-payment="handleVerifyBankPayment"
                                        @settle-app-payment="handleSettleAppPayment"
                                        @edit-bank-payment="handleEditBankPaymentFromList"
                                        @remove-bank-payment="handleRemoveBankPaymentFromList"
                                    @quick-bank-transfer="handleQuickBankTransfer"
                                    @add-deposit="handleOpenDeposit"
                                    @edit-reservation-deposit="handleEditReservationDepositFromList"
                                    @remove-reservation-deposit="handleRemoveReservationDepositFromList"
                                    @paid-in-store-updated="handlePaidInStoreUpdated"
                                        @edit-paid-in-store-cash="handleEditPaidInStoreFromList"
                                        @remove-paid-in-store-cash="handleRemovePaidInStoreFromList"
                                        @uncancel-order="handleOpenUncancelOrder"
                                        @sort="handleSort" />
                                </div>
                            </template>
                        </div>

                        <div v-if="!loading" class="shrink-0 bg-gray-50 px-4 py-3 border-t border-gray-200 sm:px-6 space-y-3">
                            <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                                <p class="text-sm text-gray-700">
                                    <span class="hidden sm:inline">Mostrando
                                        <span class="font-medium">{{ (currentPage - 1) * pageSize + 1 }}</span>
                                        a
                                        <span class="font-medium">{{
                                            Math.min(currentPage * pageSize, totalCount)
                                        }}</span>
                                        de
                                        <span class="font-medium">{{ totalCount }}</span>
                                        resultados ·
                                    </span>
                                    <span class="text-gray-600">Por página: <span class="font-medium text-gray-900">{{
                                        pageSize }}</span></span>
                                </p>
                                <div class="flex items-center gap-3 min-w-0 max-w-full sm:max-w-md flex-1">
                                    <input v-model.number="pageSize" type="range" min="10" max="100" step="5"
                                        class="flex-1 min-w-0 h-2 accent-emerald-600 cursor-pointer"
                                        @change="handlePageSizeChange" />
                                </div>
                            </div>

                            <div v-if="totalPages > 1" class="flex flex-wrap items-center justify-between gap-2">
                                <div class="flex sm:hidden w-full justify-between">
                                    <BaseButton variant="secondary" size="sm" :disabled="currentPage === 1"
                                        @click="changePage(currentPage - 1)">
                                        Anterior
                                    </BaseButton>
                                    <BaseButton variant="secondary" size="sm" :disabled="currentPage === totalPages"
                                        @click="changePage(currentPage + 1)">
                                        Siguiente
                                    </BaseButton>
                                </div>
                                <nav
                                    class="hidden sm:flex relative z-0 mx-auto inline-flex rounded-md shadow-sm -space-x-px">
                                    <button :disabled="currentPage === 1"
                                        class="relative inline-flex items-center px-2 py-2 rounded-l-md border border-gray-300 bg-white text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                                        @click="changePage(currentPage - 1)">
                                        <ChevronLeftIcon class="h-5 w-5" />
                                    </button>
                                    <button v-for="page in visiblePages" :key="page" :class="[
                                        'relative inline-flex items-center px-4 py-2 border text-sm font-medium',
                                        page === currentPage
                                            ? 'z-10 bg-emerald-50 border-emerald-500 text-emerald-600'
                                            : 'bg-white border-gray-300 text-gray-500 hover:bg-gray-50',
                                    ]" @click="changePage(page)">
                                        {{ page }}
                                    </button>
                                    <button :disabled="currentPage === totalPages"
                                        class="relative inline-flex items-center px-2 py-2 rounded-r-md border border-gray-300 bg-white text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                                        @click="changePage(currentPage + 1)">
                                        <ChevronRightIcon class="h-5 w-5" />
                                    </button>
                                </nav>
                            </div>
                        </div>
                    </div>
                </template><!-- /tab orders -->

                <!-- ===== TAB: RESERVAS ===== -->
                <template v-if="activeTab === 'reservations'">
                    <div class="bg-white rounded-lg shadow shrink-0">
                        <div class="p-4 border-b border-gray-200">
                            <div class="flex flex-wrap items-end gap-3">
                                <div class="flex-1 min-w-[200px]">
                                    <BaseInput v-model="resSearch" placeholder="Buscar por ID, cliente, teléfono, notas..."
                                        @input="onReservationSearchInput">
                                        <template #icon><MagnifyingGlassIcon class="w-4 h-4" /></template>
                                    </BaseInput>
                                </div>
                                <div class="flex flex-wrap items-end gap-2">
                                    <div class="w-44 sm:w-48">
                                        <BaseSelect v-model="resStatus" :options="resStatusOptions" value-key="value"
                                            display-key="label" placeholder="Estado"
                                            @update:model-value="onReservationFilterChange" />
                                    </div>
                                    <div class="flex items-center gap-2 flex-wrap">
                                        <span class="text-xs text-gray-500 whitespace-nowrap">Fecha evento:</span>
                                        <BaseYmdDateRangePicker v-model:from-date="resFrom" v-model:to-date="resTo"
                                            variant="compact" @change="onReservationFilterChange" />
                                    </div>
                                    <label class="inline-flex min-h-9 items-center gap-2 text-sm text-gray-700">
                                        <input v-model="resPendingVerification" type="checkbox"
                                            class="rounded border-gray-300 text-emerald-600" @change="onReservationFilterChange" />
                                        Por verificar
                                    </label>
                                    <BaseButton v-if="resSearch || resStatus || resFrom || resTo || resPendingVerification" variant="ghost"
                                        size="sm" class="shrink-0" @click="clearResFilters">
                                        <span class="inline-flex items-center gap-1">
                                            <XMarkIcon class="w-4 h-4" />Limpiar filtros
                                        </span>
                                    </BaseButton>
                                </div>
                            </div>
                        </div>

                        <div class="px-4 py-3 bg-gray-50 flex flex-wrap items-center justify-between gap-3">
                            <div class="flex flex-wrap items-center gap-3 min-w-0">
                                <div
                                    class="flex max-w-full overflow-x-auto rounded-lg border border-gray-200 bg-white p-0.5 gap-0.5 shrink-0">
                                    <button v-for="tab in tabs" :key="'res-' + tab.value" type="button"
                                        @click="switchTab(tab.value)" :class="[
                                            'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors',
                                            activeTab === tab.value
                                                ? 'bg-emerald-600 text-white shadow-sm'
                                                : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900',
                                        ]">
                                        <component :is="tab.icon" class="w-3.5 h-3.5 shrink-0" />
                                        <span class="whitespace-nowrap">{{ tab.label }}</span>
                                    </button>
                                </div>
                                <div class="text-sm text-gray-600">
                                    <span v-if="!resLoading && resFilteredItems.length > 0">
                                        Mostrando <span class="font-medium">{{ resFilteredItems.length }}</span>
                                        de <span class="font-medium">{{ resTotalCount }}</span> reservas
                                    </span>
                                    <span v-else-if="!resLoading" class="text-gray-400">No hay reservas</span>
                                    <span v-else class="text-gray-400">Cargando...</span>
                                </div>
                            </div>
                            <div class="flex items-center gap-2 shrink-0">
                                <BaseButton v-if="canManageRemoteOrders" size="sm" :loading="confirmingReservations"
                                    :disabled="confirmingReservations" @click="sendTodayReservationConfirmations">
                                    Confirmar reservas
                                </BaseButton>
                                <ReservationDepositsOverviewModal />
                                <BaseButton variant="secondary" size="sm" class="shrink-0" :loading="resLoading"
                                    @click="fetchReservations()">
                                    <ArrowPathIcon class="w-4 h-4" />
                                </BaseButton>
                            </div>
                        </div>
                    </div>

                    <div v-if="reservationConfirmationSummary" role="status" class="mb-3 rounded-lg border border-gray-200 bg-white px-4 py-3 text-sm text-gray-700">
                        {{ reservationConfirmationSummary }}
                        <details v-if="reservationConfirmationIssues.length" class="mt-1">
                            <summary class="cursor-pointer font-medium">Ver reservas pendientes de revisión</summary>
                            <ul class="mt-1 max-h-40 list-disc space-y-1 overflow-auto pl-5">
                                <li v-for="issue in reservationConfirmationIssues" :key="issue.id">
                                    #{{ issue.id }} · {{ issue.reason }}
                                </li>
                            </ul>
                        </details>
                    </div>

                    <div class="orders-table-panel bg-white rounded-lg shadow overflow-hidden min-h-0 min-w-0 flex flex-1 flex-col">
                        <div class="orders-table-scroll overflow-y-auto overflow-x-auto overscroll-contain min-h-0 min-w-0 flex-1">
                            <ReservationsTable :reservations="resFilteredItems" :loading="resLoading"
                                :sort-by="resSortBy" :sort-order="resSortOrder" @edit-customer="handleEditCustomer"
                                @edit-address="handleEditAddress" @add-deposit="handleOpenDeposit"
                                @edit-reservation-deposit="handleEditReservationDepositFromList"
                                @remove-reservation-deposit="handleRemoveReservationDepositFromList"
                                :can-verify="canManageRemoteOrders" :verifying-id="verifyingReservationId"
                                @verify-by-phone="verifyReservationByPhone" @sort="handleResSort" />
                        </div>

                        <div v-if="!resLoading && resTotalPages > 1"
                            class="shrink-0 bg-gray-50 px-4 py-3 border-t border-gray-200 sm:px-6">
                            <div class="hidden sm:flex-1 sm:flex sm:items-center sm:justify-between">
                                <p class="text-sm text-gray-700">
                                    Página <span class="font-medium">{{ resCurrentPage }}</span> de
                                    <span class="font-medium">{{ resTotalPages }}</span>
                                </p>
                                <nav class="relative z-0 inline-flex rounded-md shadow-sm -space-x-px">
                                    <button :disabled="resCurrentPage === 1"
                                        class="relative inline-flex items-center px-2 py-2 rounded-l-md border border-gray-300 bg-white text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                                        @click="resChangePage(resCurrentPage - 1)">
                                        <ChevronLeftIcon class="h-5 w-5" />
                                    </button>
                                    <button v-for="p in resVisiblePages" :key="p" :class="[
                                        'relative inline-flex items-center px-4 py-2 border text-sm font-medium',
                                        p === resCurrentPage
                                            ? 'z-10 bg-emerald-50 border-emerald-500 text-emerald-600'
                                            : 'bg-white border-gray-300 text-gray-500 hover:bg-gray-50',
                                    ]" @click="resChangePage(p)">{{ p }}</button>
                                    <button :disabled="resCurrentPage === resTotalPages"
                                        class="relative inline-flex items-center px-2 py-2 rounded-r-md border border-gray-300 bg-white text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                                        @click="resChangePage(resCurrentPage + 1)">
                                        <ChevronRightIcon class="h-5 w-5" />
                                    </button>
                                </nav>
                            </div>
                        </div>
                    </div>
                </template><!-- /tab reservations -->

        </div>

        <OrderTrackingDialog v-if="trackingOrder" v-model="showTrackingDialog" :order="trackingOrder" />
        <!-- Modales -->
        <EditCustomerModal v-if="showEditCustomerModal && selectedOrder" :open="showEditCustomerModal"
            :order="selectedOrder"
            :pending-order-type="pendingOrderType"
            :delete-reservation-associated-payments-confirmed="pendingDeleteReservationAssociations"
            @close="handleCustomerModalClose" @updated="handleOrderUpdated" />

        <AssignDeliveryModal v-if="selectedOrder" :open="showAssignDeliveryModal" :order="selectedOrder"
            :pending-status-change="pendingStatusChange || undefined" @updated="handleAssignDeliveryUpdated"
            @status-changed="clearPendingStatusChange" @close="handleAssignDeliveryModalClose" />

        <!-- Modal de cambio de tipo -->
        <EditOrderTypeModal v-if="showEditOrderTypeModal && selectedOrder" :open="showEditOrderTypeModal"
            :order="selectedOrder" @close="showEditOrderTypeModal = false" @updated="handleOrderTypeUpdated"
            @type-changed-pending="handleTypePendingChange"
            @reservation-associated-delete-confirmed="handleReservationAssociatedDeleteConfirmed"
            @open-customer-modal="handleOpenCustomerModalFromType" />

        <!-- Modal de abonos de reservas -->
        <ReservationDepositModal
            v-model="showDepositModal"
            :order="depositOrder"
            @deposited="handleDeposited"
        />

        <BaseDialog v-model="showTransferVerificationDialog" title="Verificar transferencias" size="sm">
            <div class="space-y-4">
                <BaseSelect v-model="transferVerificationBankId" :options="transferBankOptions"
                    value-key="value" display-key="label" label="Banco" placeholder="Selecciona un banco" />
                <BaseInput v-model="transferVerificationDate" type="date" label="Fecha de registro de la transferencia"
                    :error="transferVerificationDate > todayYmd() ? 'Selecciona hoy o una fecha anterior.' : undefined" />
                <p v-if="transferVerificationBankId != null && reconciliationBanks.includes(transferVerificationBankId)"
                    class="text-sm text-gray-600">
                    Procesar pendientes también asigna abonos libres cuando coinciden el importe y la cantidad de pedidos.
                </p>
            </div>
            <template #footer>
                <BaseButton variant="secondary" size="sm" @click="closeTransferVerificationDialog">
                    Cancelar
                </BaseButton>
                <BaseButton variant="outline" size="sm" :disabled="!hasTransferVerificationSelection"
                    @click="startTransferVerification()">
                    Revisar manualmente
                </BaseButton>
                <BaseButton v-if="transferVerificationBankId != null && reconciliationBanks.includes(transferVerificationBankId)"
                    size="sm" :disabled="!hasTransferVerificationSelection || requestingRun" :loading="requestingRun"
                    @click="requestReconciliationRun">
                    Procesar pendientes
                </BaseButton>
                <BaseButton v-if="remoteBranchId == null && canUnverifyPayments()" variant="primary" size="sm"
                    :disabled="!hasTransferVerificationSelection"
                    @click="requestBulkUnverify">
                    Desverificar las verificadas
                </BaseButton>
            </template>
        </BaseDialog>

        <BankReconciliationProgressDialog v-if="reconciliationProgress"
            :bank-name="reconciliationProgress.bankName" :date="reconciliationProgress.date"
            :completed-stages="reconciliationProgress.completedStages" :reading="reconciliationProgress.reading"
            :waiting-for-outlook="reconciliationProgress.waitingForOutlook"
            :status-unavailable="reconciliationRunError" :refresh-failed="reconciliationProgress.refreshFailed"
            :result="reconciliationProgress.result" @retry="retryReconciliationProgress" @close="closeReconciliationProgress" />

        <BaseDialog v-model="showBulkUnverifyDialog" title="Desverificar transferencias" size="sm"
            :dismissible="!bulkUnverifyBusy">
            <div class="space-y-3 text-sm text-gray-600">
                <p>
                    Se desverificarán las transferencias registradas el
                    <strong class="text-gray-900">{{ transferVerificationDate.split('-').reverse().join('/') }}</strong>
                    en <strong class="text-gray-900">{{ transferVerificationBankName }}</strong>.
                </p>
                <p>Los pagos quedarán pendientes de una nueva confirmación.</p>
                <p v-if="bulkUnverifyCountLoading" class="text-gray-500">Consultando cantidad...</p>
                <p v-else-if="bulkUnverifyCount !== null" class="font-medium text-amber-700">
                    Transferencias que serán afectadas: {{ bulkUnverifyCount }}
                </p>
            </div>
            <template #footer>
                <BaseButton variant="secondary" size="sm" :disabled="bulkUnverifyBusy"
                    @click="showBulkUnverifyDialog = false">
                    Cancelar
                </BaseButton>
                <BaseButton variant="primary" size="sm"
                    :disabled="bulkUnverifyBusy || !bulkUnverifyCount"
                    :loading="bulkUnverifyLoading" @click="confirmBulkUnverify">
                    Confirmar
                </BaseButton>
            </template>
        </BaseDialog>

        <BaseDialog v-model="showRemoveBankPaymentDialog" title="Eliminar pago bancario" size="sm">
            <p class="text-sm text-gray-600">
                ¿Eliminar la transferencia
                <span v-if="removeBankPaymentTarget" class="font-medium text-gray-900">{{
                    removeBankPaymentTarget.payment.bankName
                }}</span>
                por
                <span v-if="removeBankPaymentTarget" class="font-medium tabular-nums">{{
                    formatCurrency(removeBankPaymentTarget.payment.amount)
                }}</span>
                ?
            </p>
            <template #footer>
                <BaseButton variant="secondary" size="sm" :disabled="removeBankPaymentLoading"
                    @click="closeRemoveBankPaymentDialog">
                    Cancelar
                </BaseButton>
                <BaseButton variant="primary" size="sm" class="bg-red-600 hover:bg-red-700"
                    :loading="removeBankPaymentLoading" @click="confirmRemoveBankPayment">
                    Eliminar
                </BaseButton>
            </template>
        </BaseDialog>

        <BaseDialog v-model="showEditBankPaymentDialog" title="Editar monto — pago bancario" size="sm">
            <div v-if="editBankPaymentTarget" class="space-y-3">
                <p class="text-sm text-gray-600">
                    {{ editBankPaymentTarget.payment.bankName }} — máximo
                    {{ formatCurrency(maxEditBankPaymentAmount) }}
                </p>
                <BaseInput v-model.number="editBankPaymentAmount" type="number" :max="maxEditBankPaymentAmount"
                    placeholder="Monto" class="w-full" />
            </div>
            <template #footer>
                <BaseButton variant="secondary" size="sm" :disabled="editBankPaymentLoading"
                    @click="closeEditBankPaymentDialog">
                    Cancelar
                </BaseButton>
                <BaseButton variant="primary" size="sm" :loading="editBankPaymentLoading"
                    @click="confirmEditBankPayment">
                    Guardar
                </BaseButton>
            </template>
        </BaseDialog>

        <BaseDialog v-model="showRemovePaidInStoreDialog" title="Quitar cobro en tienda" size="sm">
            <p v-if="removePaidInStoreTarget" class="text-sm text-gray-600">
                Se quitará el registro de efectivo cobrado en sucursal
                (<span class="font-medium tabular-nums">{{ formatCurrency(removePaidInStoreTarget.displayAmount) }}</span>).
                Podrás volver a marcar transferencia o “Pagó?”.
            </p>
            <template #footer>
                <BaseButton variant="secondary" size="sm" :disabled="removePaidInStoreLoading"
                    @click="closeRemovePaidInStoreDialog">
                    Cancelar
                </BaseButton>
                <BaseButton variant="primary" size="sm" class="bg-red-600 hover:bg-red-700"
                    :loading="removePaidInStoreLoading" @click="confirmRemovePaidInStore">
                    Quitar
                </BaseButton>
            </template>
        </BaseDialog>

        <BaseDialog v-model="showEditPaidInStoreDialog" title="Editar monto — efectivo en tienda" size="sm">
            <div v-if="editPaidInStoreTarget" class="space-y-3">
                <p class="text-sm text-gray-600">
                    Máximo permitido
                    {{ formatCurrency(maxEditPaidInStoreAmount) }}
                </p>
                <BaseInput v-model.number="editPaidInStoreAmount" type="number" :max="maxEditPaidInStoreAmount"
                    placeholder="Monto" class="w-full" />
            </div>
            <template #footer>
                <BaseButton variant="secondary" size="sm" :disabled="editPaidInStoreLoading"
                    @click="closeEditPaidInStoreDialog">
                    Cancelar
                </BaseButton>
                <BaseButton variant="primary" size="sm" :loading="editPaidInStoreLoading"
                    @click="confirmEditPaidInStore">
                    Guardar
                </BaseButton>
            </template>
        </BaseDialog>

        <BaseDialog v-model="showRemoveReservationDepositDialog" title="Eliminar abono de reserva" size="sm">
            <p v-if="removeReservationDepositTarget" class="text-sm text-gray-600">
                ¿Eliminar el abono de
                <span class="font-medium tabular-nums">{{
                    formatCurrency(removeReservationDepositTarget.deposit.amount)
                }}</span>
                ?
            </p>
            <template #footer>
                <BaseButton variant="secondary" size="sm" :disabled="removeReservationDepositLoading"
                    @click="closeRemoveReservationDepositDialog">
                    Cancelar
                </BaseButton>
                <BaseButton variant="primary" size="sm" class="bg-red-600 hover:bg-red-700"
                    :loading="removeReservationDepositLoading" @click="confirmRemoveReservationDeposit">
                    Eliminar
                </BaseButton>
            </template>
        </BaseDialog>

        <BaseDialog v-model="showEditReservationDepositDialog" title="Editar monto — abono de reserva" size="sm">
            <div v-if="editReservationDepositTarget" class="space-y-3">
                <p class="text-sm text-gray-600">
                    Máximo permitido {{ formatCurrency(maxEditReservationDepositAmount) }}
                </p>
                <BaseInput v-model.number="editReservationDepositAmount" type="number"
                    :max="maxEditReservationDepositAmount" placeholder="Monto" class="w-full" />
            </div>
            <template #footer>
                <BaseButton variant="secondary" size="sm" :disabled="editReservationDepositLoading"
                    @click="closeEditReservationDepositDialog">
                    Cancelar
                </BaseButton>
                <BaseButton variant="primary" size="sm" :loading="editReservationDepositLoading"
                    @click="confirmEditReservationDeposit">
                    Guardar
                </BaseButton>
            </template>
        </BaseDialog>
        <BaseDialog v-model="showUncancelOrderDialog" title="Descancelar pedido" size="sm">
            <div v-if="uncancelOrderTarget" class="space-y-3 text-sm text-gray-600">
                <p>
                    Descancelar el pedido
                    <span class="font-medium text-gray-900">#{{ uncancelOrderTarget.id }}</span>
                    y dejarlo como <span class="font-medium text-gray-900">Listo</span>?
                </p>
                <p class="text-amber-700">
                    Los pagos, abonos y rutas eliminados al cancelar no se restauran automaticamente.
                </p>
            </div>
            <template #footer>
                <BaseButton variant="secondary" size="sm" :disabled="uncancelOrderLoading"
                    @click="closeUncancelOrderDialog">
                    Cancelar
                </BaseButton>
                <BaseButton variant="primary" size="sm" :loading="uncancelOrderLoading"
                    @click="confirmUncancelOrder">
                    Descancelar
                </BaseButton>
            </template>
        </BaseDialog>

        <BaseDialog v-model="showCancelReservationDialog" title="Cancelar reserva" size="sm">
            <div v-if="cancelReservationTarget" class="space-y-3 text-sm text-gray-600">
                <p>
                    ¿Cancelar la reserva
                    <span class="font-medium text-gray-900">#{{ cancelReservationTarget.id }}</span>?
                </p>
                <p v-if="reservationHasAssociatedPayments(cancelReservationTarget)" class="text-red-700">
                    Esta reserva tiene abonos y/o transferencias asociadas. Al confirmar también se eliminarán las
                    transferencias y abonos asociados.
                </p>
            </div>
            <template #footer>
                <BaseButton variant="secondary" size="sm" :disabled="cancelReservationLoading"
                    @click="closeCancelReservationDialog">
                    Cancelar
                </BaseButton>
                <BaseButton variant="primary" size="sm" class="bg-red-600 hover:bg-red-700"
                    :loading="cancelReservationLoading" @click="confirmCancelReservation">
                    Confirmar
                </BaseButton>
            </template>
        </BaseDialog>
    </div>
</template>

<style scoped>
@media (max-height: 600px), (max-width: 639px) {
    .orders-workspace {
        overflow-y: auto;
        overscroll-behavior: contain;
    }

    .orders-table-panel {
        flex: none;
    }

    .orders-table-scroll {
        overscroll-behavior-y: auto;
    }
}
</style>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { useSessionViewState } from '@/composables/useSessionViewState'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/store/auth'
import { useBranchContextStore } from '@/store/branchContext'
import { orderManagementApi } from '@/services/MainAPI/orderManagementApi'
import { useOrderManagementUpdates } from '@/composables/useOrderManagementUpdates'
import type { RemoteOrderBranch, OrderOperationOptions } from '@/types/orderManagement'
import OrderTrackingDialog from '@/components/orders/OrderTrackingDialog.vue'

import type { OrderListItem, Order, OrderStatus, OrderBankPaymentDetail, OrderAppPaymentDetail } from '@/types/order'
import type { ReservationDeposit } from '@/types/reservationDeposit'
import { orderApi } from '@/services/MainAPI/orderApi'
import { reservationDepositApi } from '@/services/MainAPI/reservationDepositApi'
import { type OrderFilterState } from '@/composables/useOrderFilters'
import { buildOrderSearchBody } from '@/composables/useOrderSearchPayload'
import { deliverymenFromCompleteOrderPage } from '@/helpers/orderDeliverymenOptions'
import { useDebouncedCallback } from '@/composables/useDebouncedCallback'
import { useOrderPermissions } from '@/composables/useOrderPermissions'
import { useToast } from '@/composables/useToast'
import { createWhatsAppOrderLauncher, whatsAppOrderTabScope } from '@/utils/whatsappOrderTab'
import { getOrderStatusDisplayName, getOrderTypeDisplayName, useFormatting } from '@/composables/useFormatting'
import { orderCashToCollect, sumPaymentsAmounts } from '@/utils/orderCashToCollect'
import { defaultBusinessCalendar, todayYmd } from '@/utils/datetime'
import { getDateRangeForPreset, type DashboardPeriodPresetId } from '@/utils/dashboardPeriodPresets'
import { bankPaymentApi, type OutlookReconciliationStatus } from '@/services/MainAPI/bankPaymentApi'
import { whatsappApi } from '@/services/MainAPI/whatsappApi'
import { useReservationConfirmations } from '@/composables/useReservationConfirmations'
import { appPaymentApi } from '@/services/MainAPI/appPaymentApi'
import { requestActualSettlementAmount, isWompiPayment, wompiSettlementOptions } from '@/helpers/appPaymentSettlement'
import { appPaymentIsSettled } from '@/utils/orderListPayments'
import type { BankPayment, BankReconciliationRunStatus, UnassignedBankAlert } from '@/types/bank'
import BankReconciliationProgressDialog from '@/components/orders/BankReconciliationProgressDialog.vue'
import { useBanksStore } from '@/store/banks'
import { useAppsStore } from '@/store/apps'
import OrdersTable from '@/components/orders/OrdersTable.vue'
import UnassignedBankAlerts from '@/components/orders/UnassignedBankAlerts.vue'
import { ORDERS_SIGNALR_HUB_URL } from '@/config/signalr'
import { useSignalR } from '@/composables/useSignalR'
import EditCustomerModal from '@/components/orders/EditCustomerModal.vue'
import AssignDeliveryModal from '@/components/orders/AssignDeliveryModal.vue'
import EditOrderTypeModal from '@/components/orders/EditOrderTypeModal.vue'
import ReservationDepositModal from '@/components/reservations/ReservationDepositModal.vue'
import ReservationsTable from '@/components/reservations/ReservationsTable.vue'
import ReservationDepositsOverviewModal from '@/components/reservations/ReservationDepositsOverviewModal.vue'
import BaseInput from '@/components/ui/BaseInput.vue'
import BaseAlert from '@/components/ui/BaseAlert.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseDialog from '@/components/ui/BaseDialog.vue'
import BaseDateRangePicker from '@/components/ui/BaseDateRangePicker.vue'
import BaseYmdDateRangePicker from '@/components/ui/BaseYmdDateRangePicker.vue'
import {
    MagnifyingGlassIcon,
    ArrowPathIcon,
    ChevronLeftIcon,
    ChevronRightIcon,
    PlusIcon,
    XMarkIcon,
    ClipboardDocumentListIcon,
    CalendarDaysIcon,
} from '@heroicons/vue/24/outline'

const banksStore = useBanksStore()
const appsStore = useAppsStore()
const debouncedRefetchOrders = useDebouncedCallback(() => {
    void fetchOrders()
}, 300)
const debouncedRefetchReservations = useDebouncedCallback(() => {
    void fetchReservations()
}, 300)
const {
    getNextAllowedStatus,
    canChangeStatus,
    canVerifyPayments,
    canUnverifyPayments,
} = useOrderPermissions()

// ===== TABS: same table and actions; only the server-side order scope changes. =====
type TabValue = 'orders' | 'reservations' | `remote:${number}`
const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const branchContext = useBranchContextStore()
const workspaceBranchId = computed(() => authStore.isSuperadmin ? branchContext.selectedBranchId : authStore.branchId)
const canManageRemoteOrders = computed(() => ['Admin', 'Superadmin', 'Cashier'].includes(authStore.userRole ?? ''))
const remoteBranches = ref<RemoteOrderBranch[]>([])
const remoteOptions = ref<OrderOperationOptions | null>(null)
const remoteOptionsLoading = ref(false)
const remoteLoadError = ref('')
const ordersLoadError = ref('')
const pendingUpdates = ref(false)
const trackingOrder = ref<OrderListItem | null>(null)
const showTrackingDialog = ref(false)
const requestedRemoteBranch = () => {
    const id = Number(route.query.remoteBranchId)
    return Number.isSafeInteger(id) && id > 0 ? id : null
}
const activeTab = ref<TabValue>(requestedRemoteBranch() ? `remote:${requestedRemoteBranch()!}` : 'orders')
const remoteBranchId = computed(() => activeTab.value.startsWith('remote:') ? Number(activeTab.value.slice(7)) : null)
const remoteBranchName = computed(() => remoteBranches.value.find(b => b.id === remoteBranchId.value)?.name ?? `Sucursal ${remoteBranchId.value ?? ''}`)
const detailQuery = computed<Record<string, string>>((): Record<string, string> => remoteBranchId.value == null ? {} : { remoteBranchId: String(remoteBranchId.value) })
const tabs = computed(() => [
    { value: 'orders' as TabValue, label: 'Pedidos del día', icon: ClipboardDocumentListIcon },
    { value: 'reservations' as TabValue, label: 'Reservas', icon: CalendarDaysIcon },
    ...remoteBranches.value.map(branch => ({ value: `remote:${branch.id}` as TabValue, label: `Pedidos de ${branch.name}`, icon: ClipboardDocumentListIcon })),
])
let branchOptionsRequest = 0
let ordersRequest = 0
let deliverymenRequest = 0
let branchesRequest = 0
// Se actualiza al crear un nuevo destino remoto; en el resto de casos la lista
// de sucursales no necesita otra consulta por cada evento o cambio de visibilidad.
let remoteBranchesLoadedAt = 0
let remoteBranchesLoadedFor: number | null = null
let remoteBranchesInFlight: Promise<void> | null = null
let remoteBranchesInFlightFor: number | null = null
async function loadRemoteBranches(force = false): Promise<void> {
    const originId = workspaceBranchId.value
    if (!canManageRemoteOrders.value || !originId) {
        ++branchesRequest
        remoteBranches.value = []
        remoteBranchesLoadedAt = 0
        return
    }
    if (remoteBranchesInFlight && remoteBranchesInFlightFor === originId) return remoteBranchesInFlight
    if (!force && originId === remoteBranchesLoadedFor && Date.now() - remoteBranchesLoadedAt < 60_000) return

    const request = ++branchesRequest
    const pending = (async () => {
        try {
            const result = await orderManagementApi.remoteBranches()
            if (request !== branchesRequest || workspaceBranchId.value !== originId) return
            remoteBranches.value = result
            remoteBranchesLoadedFor = originId
            remoteBranchesLoadedAt = Date.now()
            remoteLoadError.value = ''
        } catch (err: unknown) {
            if (request !== branchesRequest || workspaceBranchId.value !== originId) return
            remoteLoadError.value = err instanceof Error ? err.message : 'No se pudieron cargar las sucursales con pedidos remotos.'
        }
    })()
    remoteBranchesInFlight = pending
    remoteBranchesInFlightFor = originId
    try {
        await pending
    } finally {
        if (remoteBranchesInFlight === pending) {
            remoteBranchesInFlight = null
            remoteBranchesInFlightFor = null
        }
    }
}

async function loadWorkspaceOptions() {
    const request = ++branchOptionsRequest
    remoteOptions.value = null
    if (remoteBranchId.value == null) { remoteOptionsLoading.value = false; return }
    const branch = remoteBranches.value.find(item => item.id === remoteBranchId.value)
    if (!branch) { remoteOptionsLoading.value = false; return }
    remoteOptionsLoading.value = true
    try {
        const result = await orderManagementApi.options(branch.sampleOrderId)
        if (request !== branchOptionsRequest || result.branchId !== remoteBranchId.value) return
        remoteOptions.value = result
        remoteLoadError.value = ''
    } catch (err: unknown) {
        if (request === branchOptionsRequest) remoteLoadError.value = err instanceof Error ? err.message : 'No se pudieron cargar los medios de pago de la sede destino.'
    } finally {
        if (request === branchOptionsRequest) remoteOptionsLoading.value = false
    }
}

async function activateTab(tab: TabValue) {
    if (tab.startsWith('remote:') && !remoteBranches.value.some(b => `remote:${b.id}` === tab)) return
    if (activeTab.value === tab) return
    ordersRequest++
    deliverymenRequest++
    reservationsRequest++
    debouncedRefetchOrders.cancel()
    debouncedRefetchReservations.cancel()
    if (updatesTimer) { clearTimeout(updatesTimer); updatesTimer = null }
    activeTab.value = tab
    orders.value = []
    totalCount.value = 0
    currentPage.value = 1
    deliverymenInRange.value = []
    deliveryManFilterId.value = null
    bankFilterId.value = null
    appFilterId.value = null
    appUnsettledOnly.value = false
    isTransferVerificationMode.value = false
    transferVerificationBankId.value = null
    pendingUpdates.value = false
    if (tab === 'reservations') { void fetchReservations({ background: reservations.value.length > 0 }); return }
    await Promise.all([loadWorkspaceOptions(), fetchOrdersWithDeliverymen()])
}

async function switchTab(tab: TabValue) {
    await activateTab(tab)
    const query = { ...route.query }
    if (remoteBranchId.value) query.remoteBranchId = String(remoteBranchId.value)
    else delete query.remoteBranchId
    await router.replace({ query })
}

function handleTrackOrder(order: OrderListItem) {
    trackingOrder.value = order
    showTrackingDialog.value = true
}

const { success, error, info } = useToast()
const launchWhatsApp = createWhatsAppOrderLauncher()
const whatsAppTabScope = computed(() => whatsAppOrderTabScope(authStore.user, workspaceBranchId.value))

async function handleOpenWhatsApp(orderId: number) {
    const scope = whatsAppTabScope.value
    if (!scope) return
    const destination = { name: 'WhatsApp', query: { orderId: String(orderId) } }
    const result = await launchWhatsApp(scope, orderId, router.resolve(destination).href,
        () => route.name === 'OrdersList' && whatsAppTabScope.value === scope)
    if (result === 'background') info('Pedido en WhatsApp', 'Para cambiar de pestaña automáticamente, verifica que la extensión de Señor Arroz esté activa.')
    if (result === 'blocked') error('No se pudo abrir WhatsApp', 'El navegador bloqueó la apertura de una pestaña nueva.')
}
const { formatCurrency } = useFormatting()

// Estado
const loading = ref(false)
const orders = ref<OrderListItem[]>([])
const totalCount = ref(0)
const currentPage = useSessionViewState('orders:page', 1)
const pageSize = useSessionViewState('orders:pageSize', 100)
const sortBy = useSessionViewState<'id' | 'total' | 'createdAt'>('orders:sortBy', 'id')
const sortOrder = useSessionViewState<'asc' | 'desc'>('orders:sortOrder', 'desc')
const showAdvancedFilters = ref(false)

// Filtros
const filters = useSessionViewState<OrderFilterState>('orders:filters', {
    totalQuery: '',
    search: '',
    type: null,
    status: null,
    customer: '',
})

/** Filtro servidor: pedidos con pago en este banco */
const bankFilterId = ref<number | null>(null)
const deliveryManFilterId = ref<number | null>(null)
const deliverymenInRange = ref<Array<{ value: number; label: string }>>([])

/** Filtro servidor: pedidos con pago registrado en esta app */
const appFilterId = ref<number | null>(null)

/** Filtro servidor: al menos un pago por app no liquidado (opcionalmente para la app elegida) */
const appUnsettledOnly = ref(false)

const groupByRoute = ref(false)

const datePresetId = ref<DashboardPeriodPresetId>('today')
const customDateRange = ref<[Date, Date] | null>(null)
const dateFilters = useSessionViewState('orders:dates', {
    fromDate: todayYmd(),
    toDate: todayYmd(),
})

const isTransferVerificationMode = ref(false)
const reconciliationBanks = ref<number[]>([])
const reconciliationRevision = ref(0)
const reconciliationRun = ref<BankReconciliationRunStatus | null>(null)
const reconciliationFilter = ref<'verified' | 'pending' | null>(null)
const selectedUnassignedAlert = ref<UnassignedBankAlert | null>(null)
const pendingTransferIds = computed(() => {
    const ids = reconciliationRun.value?.paymentIds
    return ids ? [...ids.pending, ...ids.review, ...ids.ready].sort((a, b) => a - b) : []
})
const reconciliationFilters = computed(() => [
    { key: 'verified' as const, label: 'verificados', count: reconciliationRun.value?.verified ?? 0 },
    { key: 'pending' as const, label: 'pendientes', count: pendingTransferIds.value.length },
])
const filteredTransferIds = computed(() => selectedUnassignedAlert.value ? undefined : reconciliationFilter.value === 'verified'
    ? reconciliationRun.value?.paymentIds?.verified ?? []
    : reconciliationFilter.value === 'pending' ? pendingTransferIds.value : undefined)
const reconciliationRunError = ref(false)
const requestingRun = ref(false)
const reconciliationProgress = ref<{
    key: string
    bankName: string
    date: string
    requestedAt?: string | null
    completedStages: number
    reading: number
    waitingForOutlook: boolean
    refreshFailed: boolean
    result: { verified: number; pending: number } | null
} | null>(null)
const refreshReconciliationOrders = useDebouncedCallback(() => {
    void fetchOrders({ background: true })
}, 180)
const refreshReconciliationAfterChange = useDebouncedCallback(() => {
    reconciliationRevision.value++
    if (reconciliationRunKey.value) void refreshReconciliationRun(true)
    else refreshReconciliationOrders.schedule()
}, 180)
let runRequest: AbortController | undefined
let runTimer: ReturnType<typeof setTimeout> | undefined
const outlookStatus = ref<OutlookReconciliationStatus | null>(null)
const outlookCredentialWarning = computed(() => outlookStatus.value?.credentialWarning)
const outlookWarningRequest = new AbortController()
const connectingOutlook = ref(false)
let reconciliationBankRequest = 0

async function connectOutlook() {
    connectingOutlook.value = true
    try {
        const { url } = await bankPaymentApi.connectOutlook()
        window.location.assign(url)
    } catch {
        connectingOutlook.value = false
        error('No se pudo abrir la autorización de Outlook. Intenta de nuevo.')
    }
}

async function loadReconciliationBanks() {
    const current = ++reconciliationBankRequest
    reconciliationBanks.value = []
    if (remoteBranchId.value != null || !canManageRemoteOrders.value) return
    try {
        const banks = await bankPaymentApi.getReconciliationBanks()
        if (current === reconciliationBankRequest) reconciliationBanks.value = banks
    } catch {
        if (current === reconciliationBankRequest) reconciliationBanks.value = []
    }
}

function refreshBankVerification(paymentId?: number, alertId?: number) {
    if (alertId != null && selectedUnassignedAlert.value?.id === alertId)
        selectedUnassignedAlert.value = null
    if (paymentId != null) {
        const payment = orders.value.flatMap(order => order.bankPayments).find(item => item.id === paymentId)
        if (payment) payment.isVerified = true
    }
    refreshReconciliationAfterChange.schedule()
}

const ordersRealtime = useSignalR(ORDERS_SIGNALR_HUB_URL)
ordersRealtime.on('BankReconciliationChanged', (orderId: number) => {
    if (reconciliationBanks.value.length && (isTransferVerificationMode.value ||
        orders.value.some(order => order.id === orderId)))
        refreshBankVerification()
})
watch([workspaceBranchId, remoteBranchId], () => { void loadReconciliationBanks() })
const transferVerificationBankId = ref<number | null>(null)
const transferVerificationDate = ref('')
const reconciliationRunKey = computed(() => isTransferVerificationMode.value && remoteBranchId.value == null &&
    bankFilterId.value != null && reconciliationBanks.value.includes(bankFilterId.value) &&
    dateFilters.value.fromDate === dateFilters.value.toDate
    ? `${workspaceBranchId.value}:${bankFilterId.value}:${dateFilters.value.fromDate}` : null)

function stopRunRefresh() {
    runRequest?.abort()
    runRequest = undefined
    if (runTimer) clearTimeout(runTimer)
    runTimer = undefined
}

function observeReconciliationProgress(run: BankReconciliationRunStatus, key: string) {
    const progress = reconciliationProgress.value
    if (!progress || progress.key !== key || progress.requestedAt === undefined || progress.result) return
    if (run.requestedAt && progress.requestedAt && Date.parse(run.requestedAt) < Date.parse(progress.requestedAt)) return
    progress.reading = run.reading
    progress.waitingForOutlook = run.waitingForOutlook === true

    if (!run.scanned || run.confirming) {
        const completed = Math.min(5, run.completedStages ?? (run.scanned ? 2 : 1))
        progress.completedStages = Math.max(progress.completedStages, completed)
        return
    }

    progress.completedStages = 6
    progress.result = { verified: run.verified, pending: run.pending + run.review + run.ready }
    void loadReconciliationResults()
}

async function loadReconciliationResults() {
    const progress = reconciliationProgress.value
    if (!progress?.result) return
    progress.refreshFailed = false
    refreshReconciliationOrders.cancel()
    const ordersResult = await fetchOrders({ background: true })
    if (reconciliationProgress.value !== progress) return
    if (ordersResult) progress.completedStages = 7
    else progress.refreshFailed = true
}

function retryReconciliationProgress() {
    if (reconciliationProgress.value?.refreshFailed) void loadReconciliationResults()
    else void refreshReconciliationRun()
}

function closeReconciliationProgress() {
    const progress = reconciliationProgress.value
    if (progress && (progress.completedStages >= 7 || progress.refreshFailed))
        reconciliationProgress.value = null
}

async function refreshReconciliationRun(syncOrders = false) {
    const key = reconciliationRunKey.value
    if (!key || bankFilterId.value == null) return
    if (runRequest) {
        if (!syncOrders) return
        stopRunRefresh()
    }
    if (runTimer) clearTimeout(runTimer)
    const request = new AbortController()
    runRequest = request
    try {
        const run = await bankPaymentApi.getReconciliationRun(bankFilterId.value, dateFilters.value.fromDate, request.signal)
        if (request.signal.aborted) return
        const previousSelection = filteredTransferIds.value?.join(',')
        const previousVerified = reconciliationRun.value?.paymentIds.verified.join(',')
        const verifiedIds = new Set(run?.paymentIds.verified)
        const verificationChanged = previousVerified != null && previousVerified !== run?.paymentIds.verified.join(',')
        reconciliationRun.value = run || null
        const selectionChanged = previousSelection !== filteredTransferIds.value?.join(',')
        const hasStaleRows = orders.value.some(order => order.bankPayments.some(payment => !payment.isVerified && verifiedIds.has(payment.id)))
        if (!syncOrders && verificationChanged) reconciliationRevision.value++
        const showingProgress = reconciliationProgress.value?.key === key
        if (!showingProgress && (syncOrders || verificationChanged || selectionChanged || hasStaleRows))
            refreshReconciliationOrders.schedule()
        reconciliationRunError.value = showingProgress && !run
        if (run && showingProgress) observeReconciliationProgress(run, key)
        if (run ? !run.scanned || run.confirming : showingProgress)
            runTimer = setTimeout(() => { void refreshReconciliationRun() }, showingProgress ? 1500 : 5000)
    } catch {
        if (!request.signal.aborted) {
            reconciliationRunError.value = true
            const showingProgress = reconciliationProgress.value?.key === key
            if (syncOrders && !showingProgress) refreshReconciliationOrders.schedule()
            if (showingProgress || reconciliationRun.value?.confirming)
                runTimer = setTimeout(() => { void refreshReconciliationRun() }, 5000)
        }
    } finally {
        if (runRequest === request) runRequest = undefined
    }
}

watch(reconciliationRunKey, key => {
    stopRunRefresh()
    refreshReconciliationAfterChange.cancel()
    refreshReconciliationOrders.cancel()
    reconciliationRun.value = null
    reconciliationRunError.value = false
    reconciliationFilter.value = null
    selectedUnassignedAlert.value = null
    if (reconciliationProgress.value && reconciliationProgress.value.key !== key)
        reconciliationProgress.value = null
    void refreshReconciliationRun()
})

function setReconciliationFilter(key: 'verified' | 'pending') {
    currentPage.value = 1
    const alreadySelected = !selectedUnassignedAlert.value && reconciliationFilter.value === key
    selectedUnassignedAlert.value = null
    reconciliationFilter.value = alreadySelected ? null : key
    refreshReconciliationOrders.cancel()
    void fetchOrders()
}

function filterByUnassignedAlert(alert: UnassignedBankAlert | null) {
    selectedUnassignedAlert.value = alert
    if (alert) filters.value.totalQuery = ''
    reconciliationFilter.value = 'pending'
    currentPage.value = 1
    refreshReconciliationOrders.cancel()
    void fetchOrders()
}

const hasTransferVerificationSelection = computed(() =>
    transferVerificationBankId.value != null
    && /^\d{4}-\d{2}-\d{2}$/.test(transferVerificationDate.value)
    && transferVerificationDate.value <= todayYmd(),
)
const showTransferVerificationDialog = ref(false)
const showBulkUnverifyDialog = ref(false)
const bulkUnverifyCount = ref<number | null>(null)
const bulkUnverifyCountLoading = ref(false)
const bulkUnverifyLoading = ref(false)
const bulkUnverifyBusy = computed(() => bulkUnverifyCountLoading.value || bulkUnverifyLoading.value)
const verifyingPaymentIds = new Set<number>()

// Modales
const showEditCustomerModal = ref(false)
const showAssignDeliveryModal = ref(false)
const showEditOrderTypeModal = ref(false)
const selectedOrder = ref<OrderListItem | null>(null)
const pendingStatusChange = ref<OrderStatus | null>(null)
const pendingOrderType = ref<'onsite' | 'delivery' | 'reservation' | null>(null)
const originalOrderType = ref<'onsite' | 'delivery' | 'reservation' | null>(null)
const pendingDeleteReservationAssociations = ref(false)

const showRemoveBankPaymentDialog = ref(false)
const removeBankPaymentTarget = ref<{ order: OrderListItem; payment: OrderBankPaymentDetail } | null>(null)
const removeBankPaymentLoading = ref(false)

const showEditBankPaymentDialog = ref(false)
const editBankPaymentTarget = ref<{ order: OrderListItem; payment: OrderBankPaymentDetail } | null>(null)
const editBankPaymentAmount = ref(0)
const editBankPaymentLoading = ref(false)

const showRemoveReservationDepositDialog = ref(false)
const removeReservationDepositTarget = ref<{ order: OrderListItem; deposit: ReservationDeposit } | null>(null)
const removeReservationDepositLoading = ref(false)

const showEditReservationDepositDialog = ref(false)
const editReservationDepositTarget = ref<{ order: OrderListItem; deposit: ReservationDeposit } | null>(null)
const editReservationDepositAmount = ref(0)
const editReservationDepositLoading = ref(false)

const showRemovePaidInStoreDialog = ref(false)
const removePaidInStoreTarget = ref<{ order: OrderListItem; displayAmount: number } | null>(null)
const removePaidInStoreLoading = ref(false)

const showUncancelOrderDialog = ref(false)
const uncancelOrderTarget = ref<OrderListItem | null>(null)
const uncancelOrderLoading = ref(false)

const showEditPaidInStoreDialog = ref(false)
const editPaidInStoreTarget = ref<OrderListItem | null>(null)
const editPaidInStoreAmount = ref(0)
const editPaidInStoreLoading = ref(false)

const showCancelReservationDialog = ref(false)
const cancelReservationTarget = ref<OrderListItem | null>(null)
const cancelReservationLoading = ref(false)

const maxEditPaidInStoreAmount = computed(() => {
    const t = editPaidInStoreTarget.value
    if (!t) return 0
    return t.total - sumPaymentsAmounts(t.bankPayments) - sumPaymentsAmounts(t.appPayments)
})

const maxEditBankPaymentAmount = computed(() => {
    const t = editBankPaymentTarget.value
    if (!t) return 0
    const totalPay =
        sumPaymentsAmounts(t.order.bankPayments) + sumPaymentsAmounts(t.order.appPayments)
    return t.order.total - totalPay + t.payment.amount
})

const maxEditReservationDepositAmount = computed(() => {
    const t = editReservationDepositTarget.value
    if (!t) return 0
    return orderCashToCollect(t.order.total, t.order, {
        paidInStoreCash: t.order.paidInStoreCash,
        paidInStoreCashAmount: t.order.paidInStoreCashAmount,
    }) + t.deposit.amount
})

// Opciones de filtros
const typeOptions: Array<{ value: string | null; label: string }> = [
    { value: null, label: 'Todos los tipos' },
    { value: 'onsite', label: 'En el local' },
    { value: 'delivery', label: 'Domicilio' },
    { value: 'reservation', label: 'Reserva' },
]

const statusOptions: Array<{ value: string | null; label: string }> = [
    { value: null, label: 'Todos los estados' },
    { value: 'taken', label: 'Tomado' },
    { value: 'in_preparation', label: 'En preparación' },
    { value: 'ready', label: 'Listo' },
    { value: 'on_the_way', label: 'En camino' },
    { value: 'delivered', label: 'Entregado' },
    { value: 'cancelled', label: 'Cancelado' },
]

const datePresetOptions = [
    { value: 'today' as DashboardPeriodPresetId, label: 'Hoy' },
    { value: 'yesterday' as DashboardPeriodPresetId, label: 'Ayer' },
    { value: 'this_fortnight' as DashboardPeriodPresetId, label: 'Esta quincena' },
    { value: 'last_fortnight' as DashboardPeriodPresetId, label: 'Quincena pasada' },
    { value: 'this_month' as DashboardPeriodPresetId, label: 'Este mes' },
    { value: 'last_month' as DashboardPeriodPresetId, label: 'Mes pasado' },
    { value: 'this_year' as DashboardPeriodPresetId, label: 'Este año' },
    { value: 'custom' as DashboardPeriodPresetId, label: 'Rango personalizado' },
]

const deliveryManFilterOptions = computed(() => [
    { value: null as number | null, label: 'Todos los domiciliarios' },
    ...deliverymenInRange.value,
])

const bankFilterOptions = computed(() => {
    const items = remoteBranchId.value == null ? banksStore.options : remoteOptions.value?.banks || []
    const active = items.filter((b) => b.active).sort((a, b) => a.name.localeCompare(b.name))
    return [
        { value: null as number | null, label: 'Todos los bancos' },
        ...active.map((b) => ({ value: b.id, label: b.name })),
    ]
})

const transferBankOptions = computed(() =>
    bankFilterOptions.value.filter((option) => option.value !== null),
)

const transferVerificationBankName = computed(() => {
    const bank = transferBankOptions.value.find(
        (option) => option.value === transferVerificationBankId.value,
    )
    return bank?.label || 'Banco seleccionado'
})

const activeTransferBankName = computed(() =>
    transferBankOptions.value.find((option) => option.value === bankFilterId.value)?.label,
)

const isTransferInRange = (order: OrderListItem, payment: OrderBankPaymentDetail) => {
    const registeredAt = payment.sourceReservationDepositId == null ? payment.createdAt
        : order.reservationDeposits?.find(deposit => deposit.id === payment.sourceReservationDepositId)?.receivedAt
    if (payment.bankId !== bankFilterId.value || !registeredAt) return false

    const day = defaultBusinessCalendar.formatYmd(registeredAt)
    return day >= dateFilters.value.fromDate && day <= dateFilters.value.toDate
}
const isPendingTransferInRange = (order: OrderListItem, payment: OrderBankPaymentDetail) =>
    !payment.isVerified && isTransferInRange(order, payment)

const displayedOrders = computed<OrderListItem[]>(() => {
    if (!isTransferVerificationMode.value || selectedUnassignedAlert.value) {
        return orders.value
    }

    const selected = filteredTransferIds.value ? new Set(filteredTransferIds.value) : undefined
    return orders.value
        .map((order) => ({
            ...order,
            bankPayments: order.bankPayments
                .filter(payment => selected
                    ? selected.has(payment.id) && payment.isVerified === (reconciliationFilter.value === 'verified') && isTransferInRange(order, payment)
                    : isPendingTransferInRange(order, payment))
                .sort((a, b) => a.amount - b.amount || a.id - b.id),
        }))
        .filter((order) => order.bankPayments.length > 0)
        .sort((a, b) =>
            (a.bankPayments[0]?.amount ?? 0) - (b.bankPayments[0]?.amount ?? 0)
            || (a.bankPayments[0]?.id ?? 0) - (b.bankPayments[0]?.id ?? 0),
        )
})

const appFilterOptions = computed(() => {
    const items = remoteBranchId.value == null ? appsStore.options : remoteOptions.value?.apps || []
    const active = items.filter((a) => a.active).sort((a, b) => a.name.localeCompare(b.name))
    return [
        { value: null as number | null, label: 'Todas las apps' },
        ...active.map((a) => ({ value: a.id, label: a.name })),
    ]
})

const routeTimeFormatter = new Intl.DateTimeFormat('es-CO', {
    timeZone: 'America/Bogota',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
})
const routeDayFormatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
})
const routeClock = ref(Date.now())
let routeClockTimer: ReturnType<typeof setInterval> | null = null
onMounted(() => {
    routeClockTimer = setInterval(() => { routeClock.value = Date.now() }, 30_000)
})
onUnmounted(() => {
    if (routeClockTimer != null) clearInterval(routeClockTimer)
})

const formatRouteTime = (value: string | Date) => routeTimeFormatter.format(
    value instanceof Date ? value : new Date(value),
)

const humanizeRouteMinutes = (seconds: number) => {
    const minutes = Math.max(0, Math.round(Math.abs(seconds) / 60))
    return `${minutes} ${minutes === 1 ? 'minuto' : 'minutos'}`
}

const routeTimingText = (orders: OrderListItem[]) => {
    const route = orders.find((o) => o.deliveryRouteStartedAtUtc) ?? orders[0]
    if (!route?.deliveryRouteStartedAtUtc) return ''

    let startedAt = new Date(route.deliveryRouteStartedAtUtc)
    const metaSeconds = route.deliveryRouteMetaDurationSeconds
    const completedAtValue = route.deliveryRouteCompletedAtUtc
    const isStaleActiveRoute = !completedAtValue
        && routeDayFormatter.format(startedAt) !== routeDayFormatter.format(routeClock.value)
    if (isStaleActiveRoute) {
        const currentOrderStarts = orders
            .map((o) => o.statusTimes?.ontheway ?? o.statusTimes?.delivery_man_assigned)
            .filter((value): value is string => Boolean(value))
            .map((value) => new Date(value))
            .filter((value) => routeDayFormatter.format(value) === routeDayFormatter.format(routeClock.value))
            .sort((a, b) => a.getTime() - b.getTime())
        if (currentOrderStarts.length > 0) startedAt = currentOrderStarts[0]!
    }
    const parts = [`salió a las ${formatRouteTime(startedAt)}`]

    if (completedAtValue) {
        const completedAt = new Date(completedAtValue)
        const actualSeconds = route.deliveryRouteActualDurationSeconds
            ?? Math.max(0, Math.round((completedAt.getTime() - startedAt.getTime()) / 1000))
        parts.push(`ruta completada a las ${formatRouteTime(completedAt)}`)
        if (metaSeconds != null) {
            const difference = actualSeconds - metaSeconds
            if (Math.abs(difference) < 30) parts.push('a tiempo')
            else if (difference > 0) parts.push(`${humanizeRouteMinutes(difference)} de demora`)
            else parts.push(`${humanizeRouteMinutes(difference)} antes`)
        }
        return parts.join(' · ')
    }

    if (metaSeconds != null) {
        const expectedAt = new Date(startedAt.getTime() + metaSeconds * 1000)
        const remainingSeconds = Math.round((expectedAt.getTime() - routeClock.value) / 1000)
        parts.push(`regreso estimado ${formatRouteTime(expectedAt)}`)
        parts.push(remainingSeconds >= 0
            ? `debe llegar en ${humanizeRouteMinutes(remainingSeconds)}`
            : `debió llegar hace ${humanizeRouteMinutes(remainingSeconds)}`)
    }
    return parts.join(' · ')
}

/** Bloques por deliveryRouteId para vista agrupada (mismo criterio que en detalle domiciliario). */
const orderRouteBlocks = computed(() => {
    const list = displayedOrders.value
    const buckets = new Map<string, OrderListItem[]>()
    const keyFor = (o: OrderListItem) =>
        o.deliveryRouteId != null ? `r:${o.deliveryRouteId}` : 'none'

    for (const o of list) {
        const k = keyFor(o)
        if (!buckets.has(k)) buckets.set(k, [])
        buckets.get(k)!.push(o)
    }

    const keys = [...buckets.keys()].sort((a, b) => {
        if (a === 'none') return 1
        if (b === 'none') return -1
        return Number(b.slice(2)) - Number(a.slice(2))
    })

    return keys.map((k) => {
        const ords = buckets.get(k)!
        if (k === 'none') {
            return {
                key: k,
                title: 'Sin ruta asignada',
                subtitle: '' as string,
                orders: ords,
            }
        }
        const id = Number(k.slice(2))
        const dmName = ords.find((o) => o.deliveryManName)?.deliveryManName ?? null
        const timing = routeTimingText(ords)
        return {
            key: k,
            title: `Ruta #${id}`,
            subtitle: [dmName ? `Domiciliario: ${dmName}` : 'Sin domiciliario', timing]
                .filter(Boolean)
                .join(' · '),
            orders: ords,
        }
    })
})

const totalPages = computed(() => Math.ceil(totalCount.value / pageSize.value))

const visiblePages = computed(() => {
    const pages: number[] = []
    const maxVisible = 5
    let start = Math.max(1, currentPage.value - Math.floor(maxVisible / 2))
    let end = Math.min(totalPages.value, start + maxVisible - 1)

    if (end - start + 1 < maxVisible) {
        start = Math.max(1, end - maxVisible + 1)
    }

    for (let i = start; i <= end; i++) {
        pages.push(i)
    }

    return pages
})

const visibleDateRange = computed<[Date, Date]>(() => {
    if (datePresetId.value === 'custom' && customDateRange.value) {
        return customDateRange.value
    }

    const [from, to] = getDateRangeForPreset(datePresetId.value, new Date())
    return [from, to]
})

const hasAdvancedFiltersActive = computed(() => !!(
    filters.value.type ||
    filters.value.status ||
    bankFilterId.value != null ||
    appFilterId.value != null ||
    appUnsettledOnly.value ||
    deliveryManFilterId.value != null
))

const hasActiveFilters = computed(() => {
    const defaultFrom = todayYmd()
    const toDiffers = dateFilters.value.toDate && dateFilters.value.toDate !== defaultFrom
    const fromDiffers = dateFilters.value.fromDate && dateFilters.value.fromDate !== defaultFrom
    return !!(
        filters.value.totalQuery?.trim() ||
        filters.value.search ||
        filters.value.customer ||
        hasAdvancedFiltersActive.value ||
        fromDiffers ||
        toDiffers
    )
})

watch(
    hasAdvancedFiltersActive,
    (active) => {
        if (active) {
            showAdvancedFilters.value = true
        }
    },
    { immediate: true },
)

const toYmd = (date: Date) => defaultBusinessCalendar.formatYmd(date)

const currentDateRangeFromFilters = (): [Date, Date] => {
    const from = dateFilters.value.fromDate || todayYmd()
    const to = dateFilters.value.toDate || from
    const fromParts = from.split('-').map(Number)
    const toParts = to.split('-').map(Number)
    return [
        defaultBusinessCalendar.zonedDayFromPickerLocalDate(new Date(fromParts[0], fromParts[1] - 1, fromParts[2])),
        defaultBusinessCalendar.zonedDayFromPickerLocalDate(new Date(toParts[0], toParts[1] - 1, toParts[2])),
    ]
}

const applyDateRange = (range: [Date, Date]) => {
    dateFilters.value = {
        fromDate: toYmd(range[0]),
        toDate: toYmd(range[1]),
    }
}

const toggleAdvancedFilters = () => {
    showAdvancedFilters.value = !showAdvancedFilters.value
}

// Métodos
let lastOrdersFetchedAt = 0
const inFlightOrderSearches = new Map<string, ReturnType<typeof orderApi.searchOrders>>()
const searchControllers = new Map<string, AbortController>()
const deliverymenOptionsRequests = new Map<string, ReturnType<typeof orderApi.getDeliverymanOptions>>()
function searchOrdersOnce(scope: TabValue, body: Record<string, unknown>) {
    // Coalesce equal queries (initial load + reconnect) without deduplicating
    // the separate deliverymen search that keeps the full driver filter updated.
    const key = JSON.stringify([workspaceBranchId.value, scope, body])
    const pending = inFlightOrderSearches.get(key)
    if (pending) return pending
    for (const [otherKey, controller] of searchControllers) {
        if (otherKey !== key) { controller.abort(); searchControllers.delete(otherKey) }
    }
    const controller = new AbortController()
    searchControllers.set(key, controller)
    const request = orderApi.searchOrders(body, controller.signal)
    inFlightOrderSearches.set(key, request)
    const clear = () => {
        if (inFlightOrderSearches.get(key) === request) { inFlightOrderSearches.delete(key); searchControllers.delete(key) }
    }
    void request.then(clear, clear)
    return request
}
type OrdersSearchSnapshot = {
    response: Awaited<ReturnType<typeof orderApi.searchOrders>>
    body: Record<string, unknown>
    scope: TabValue
}
const fetchOrders = async (options: { background?: boolean } = {}): Promise<OrdersSearchSnapshot | null> => {
    const request = ++ordersRequest
    const scope = activeTab.value
    // A background refresh must never replace existing rows with the spinner.
    if (!options.background) loading.value = true
    ordersLoadError.value = ''
    try {
        const searchParts = [filters.value.search, filters.value.customer]
            .map((s) => s.trim())
            .filter(Boolean)
        const combinedSearch = searchParts.join(' ').trim()

        const body = buildOrderSearchBody({
            page: currentPage.value,
            pageSize: pageSize.value,
            sortBy: sortBy.value,
            sortOrder: sortOrder.value,
            excludeFutureReservations: remoteBranchId.value == null,
            remoteOnly: remoteBranchId.value != null,
            branchId: remoteBranchId.value ?? undefined,
            fromDate: dateFilters.value.fromDate || undefined,
            toDate: dateFilters.value.toDate || undefined,
            bankId: bankFilterId.value,
            transferVerificationMode: isTransferVerificationMode.value,
            transferPaymentIds: isTransferVerificationMode.value ? filteredTransferIds.value : undefined,
            transferMatchAmount: isTransferVerificationMode.value ? selectedUnassignedAlert.value?.amount : undefined,
            appId: appFilterId.value,
            appPaymentsUnsettledOnly: appUnsettledOnly.value,
            search: combinedSearch,
            totalQuery: filters.value.totalQuery,
            type: filters.value.type,
            status: filters.value.status,
            deliveryManId: deliveryManFilterId.value ?? undefined,
        })

        if (remoteBranchId.value != null && !remoteBranches.value.some(b => b.id === remoteBranchId.value)) {
            throw new Error('No se pudo validar la sucursal remota. Reintenta cargar las sucursales.')
        }
        const response = await searchOrdersOnce(scope, body)
        if (request !== ordersRequest || scope !== activeTab.value) return null
        orders.value = response.items
        totalCount.value = response.totalCount
        lastOrdersFetchedAt = Date.now()
        return { response, body, scope }
    } catch (err: any) {
        if (request !== ordersRequest || scope !== activeTab.value) return null
        if (!options.background) {
            orders.value = []
            totalCount.value = 0
        }
        ordersLoadError.value = err.message || 'No se pudieron cargar los pedidos.'
        if (!options.background) error('Error al cargar pedidos', err.message)
        return null
    } finally {
        if (request === ordersRequest) loading.value = false
    }
}

const onOrdersTextFilterInput = () => {
    ordersRequest++
    currentPage.value = 1
    debouncedRefetchOrders.schedule()
}

const onOrdersSelectFilterChange = () => {
    currentPage.value = 1
    debouncedRefetchOrders.cancel()
    void fetchOrders()
}

const onDeliveryManFilterChange = () => {
    currentPage.value = 1
    debouncedRefetchOrders.cancel()
    void fetchOrders()
}

const onAppFilterChange = () => {
    currentPage.value = 1
    debouncedRefetchOrders.cancel()
    void fetchOrders()
}

const onAppUnsettledChange = () => {
    currentPage.value = 1
    debouncedRefetchOrders.cancel()
    void fetchOrders()
}

const onDatePresetChange = (value: DashboardPeriodPresetId) => {
    void applyOrdersDateFilters(value)
}

const onOrdersRangeChange = (range: [Date, Date]) => {
    void applyOrdersDateFilters('custom', range)
}

const onDateFiltersChange = () => {
    currentPage.value = 1
    debouncedRefetchOrders.cancel()
    void fetchOrders()
}

const loadDeliverymenInRange = async (mainPage: OrdersSearchSnapshot | null = null) => {
    if (remoteBranchId.value != null && !remoteBranches.value.some(b => b.id === remoteBranchId.value)) {
        deliverymenInRange.value = []
        return
    }
    const request = ++deliverymenRequest
    const scope = activeTab.value
    try {
        // The ordinary search already contains EVERY deliveryman's orders
        // when the complete, unfiltered day fits on the main page.
        // Keep the original exhaustive search as the fallback for pagination
        // and any filtering. No deliveryman disappears from the dropdown.
        const completeOptions = mainPage?.scope === scope
            ? deliverymenFromCompleteOrderPage(mainPage.body, mainPage.response)
            : null
        if (completeOptions !== null && completeOptions !== undefined) {
            deliverymenInRange.value = completeOptions
            return
        }
        const params = { fromDate: dateFilters.value.fromDate || undefined, toDate: dateFilters.value.toDate || undefined,
            branchId: remoteBranchId.value ?? undefined, remoteOnly: remoteBranchId.value != null }
        const key = JSON.stringify([workspaceBranchId.value, params])
        let pending = deliverymenOptionsRequests.get(key)
        if (!pending) {
            pending = orderApi.getDeliverymanOptions(params)
            deliverymenOptionsRequests.set(key, pending)
            const clear = () => { if (deliverymenOptionsRequests.get(key) === pending) deliverymenOptionsRequests.delete(key) }
            void pending.then(clear, clear)
        }
        const options = await pending
        if (request !== deliverymenRequest || scope !== activeTab.value) return
        deliverymenInRange.value = options

        if (
            deliveryManFilterId.value != null &&
            !deliverymenInRange.value.some((item) => item.value === deliveryManFilterId.value)
        ) {
            deliveryManFilterId.value = null
        }
    } catch (err: any) {
        if (request !== deliverymenRequest || scope !== activeTab.value) return
        deliverymenInRange.value = []
        error('Error al cargar domiciliarios', err.message)
    }
}

const fetchOrdersWithDeliverymen = async () => {
    const scope = activeTab.value
    const mainPage = await fetchOrders()
    if (scope !== activeTab.value) return
    await loadDeliverymenInRange(mainPage)
}

const applyOrdersDateFilters = async (
    value: DashboardPeriodPresetId,
    range?: [Date, Date],
) => {
    datePresetId.value = value

    if (value === 'custom') {
        const nextRange = range ?? customDateRange.value ?? currentDateRangeFromFilters()
        customDateRange.value = nextRange
        applyDateRange(nextRange)
    } else {
        customDateRange.value = null
        applyDateRange(getDateRangeForPreset(value, new Date()))
    }

    currentPage.value = 1
    debouncedRefetchOrders.cancel()
    await fetchOrdersWithDeliverymen()
}

const clearFilters = () => {
    filters.value = {
        totalQuery: '',
        search: '',
        type: null,
        status: null,
        customer: '',
    }
    bankFilterId.value = null
    deliveryManFilterId.value = null
    appFilterId.value = null
    appUnsettledOnly.value = false
    isTransferVerificationMode.value = false
    transferVerificationBankId.value = null
    datePresetId.value = 'today'
    customDateRange.value = null
    dateFilters.value = {
        fromDate: todayYmd(),
        toDate: todayYmd(),
    }
    currentPage.value = 1
    debouncedRefetchOrders.cancel()
    void applyOrdersDateFilters('today')
}

const openTransferVerificationDialog = () => {
    transferVerificationBankId.value = bankFilterId.value
    const { fromDate, toDate } = dateFilters.value
    transferVerificationDate.value = fromDate && fromDate === toDate ? fromDate : todayYmd()
    showTransferVerificationDialog.value = true
}

const closeTransferVerificationDialog = () => {
    showTransferVerificationDialog.value = false
    transferVerificationBankId.value = null
}

const startTransferVerification = async (loadOrders = true) => {
    const bankId = transferVerificationBankId.value
    if (bankId == null || !hasTransferVerificationSelection.value) return

    showTransferVerificationDialog.value = false
    isTransferVerificationMode.value = true
    reconciliationFilter.value = null
    selectedUnassignedAlert.value = null
    bankFilterId.value = bankId
    filters.value = {
        totalQuery: '',
        search: '',
        type: null,
        status: null,
        customer: '',
    }
    deliveryManFilterId.value = null
    appFilterId.value = null
    appUnsettledOnly.value = false
    const date = transferVerificationDate.value
    dateFilters.value = { fromDate: date, toDate: date }
    datePresetId.value = date === todayYmd() ? 'today' : 'custom'
    customDateRange.value = datePresetId.value === 'custom' ? currentDateRangeFromFilters() : null
    currentPage.value = 1
    debouncedRefetchOrders.cancel()
    if (loadOrders) await fetchOrders()
}

async function requestReconciliationRun() {
    const bankId = transferVerificationBankId.value
    const date = transferVerificationDate.value
    const branchId = workspaceBranchId.value
    if (bankId == null || !hasTransferVerificationSelection.value || requestingRun.value) return
    requestingRun.value = true
    showTransferVerificationDialog.value = false
    reconciliationRunError.value = false
    const key = `${branchId}:${bankId}:${date}`
    reconciliationProgress.value = {
        key, bankName: transferVerificationBankName.value, date, completedStages: 0, reading: 0,
        waitingForOutlook: false, refreshFailed: false, result: null,
    }
    try {
        const run = await bankPaymentApi.requestReconciliationRun(bankId, date)
        if (workspaceBranchId.value !== branchId || bankId !== transferVerificationBankId.value ||
            date !== transferVerificationDate.value || !reconciliationProgress.value) {
            reconciliationProgress.value = null
            return
        }
        reconciliationProgress.value.requestedAt = run.requestedAt ?? null
        await startTransferVerification(false)
        stopRunRefresh()
        reconciliationRun.value = run
        observeReconciliationProgress(run, key)
        void refreshReconciliationRun()
    } catch {
        reconciliationProgress.value = null
        error('No se pudo programar la conciliación. Intenta de nuevo.')
    } finally {
        requestingRun.value = false
    }
}

const requestBulkUnverify = async () => {
    if (remoteBranchId.value != null) return
    const bankId = transferVerificationBankId.value
    if (bankId == null || !hasTransferVerificationSelection.value || !canUnverifyPayments() || bulkUnverifyBusy.value) return
    const date = transferVerificationDate.value

    showTransferVerificationDialog.value = false
    showBulkUnverifyDialog.value = true
    bulkUnverifyCount.value = null
    bulkUnverifyCountLoading.value = true

    try {
        const result = await bankPaymentApi.getBankPayments({
            bankId,
            verified: true,
            fromDate: date,
            toDate: date,
            page: 1,
            pageSize: 1,
        })
        bulkUnverifyCount.value = result.totalCount
    } catch (err: any) {
        showBulkUnverifyDialog.value = false
        error('Error al consultar transferencias', err.message || 'No se pudo obtener la cantidad de transferencias')
    } finally {
        bulkUnverifyCountLoading.value = false
    }
}

const confirmBulkUnverify = async () => {
    if (remoteBranchId.value != null) return
    const bankId = transferVerificationBankId.value
    if (bankId == null || !hasTransferVerificationSelection.value || !canUnverifyPayments()
        || bulkUnverifyBusy.value || !bulkUnverifyCount.value) return

    bulkUnverifyLoading.value = true
    try {
        const result = await bankPaymentApi.unverifyBankPaymentsByDate(bankId, transferVerificationDate.value)
        success('Transferencias desverificadas', 6000, `${result.count} transferencia(s) fueron desverificadas. Usa Procesar pendientes para iniciar otro lote.`)
        showBulkUnverifyDialog.value = false
        await startTransferVerification(false)
        stopRunRefresh()
        reconciliationRevision.value++
        await Promise.all([refreshReconciliationRun(), fetchOrders({ background: true })])
    } catch (err: any) {
        error('Error al desverificar transferencias', err.message || 'No se pudieron desverificar las transferencias')
    } finally {
        bulkUnverifyLoading.value = false
    }
}

const exitTransferVerificationMode = () => {
    showTransferVerificationDialog.value = false
    showBulkUnverifyDialog.value = false
    clearFilters()
}

const onBankFilterChange = () => {
    if (bankFilterId.value == null) isTransferVerificationMode.value = false
    currentPage.value = 1
    debouncedRefetchOrders.cancel()
    void fetchOrders()
}

const changePage = (page: number) => {
    if (page >= 1 && page <= totalPages.value) {
        currentPage.value = page
        fetchOrders()
    }
}

const handlePageSizeChange = () => {
    let n = pageSize.value
    if (n < 10) n = 10
    if (n > 100) n = 100
    n = Math.round(n / 5) * 5
    pageSize.value = n
    currentPage.value = 1
    fetchOrders()
}

const handleSort = (column: 'id' | 'total' | 'createdAt') => {
    if (sortBy.value === column) {
        sortOrder.value = sortOrder.value === 'asc' ? 'desc' : 'asc'
    } else {
        sortBy.value = column
        sortOrder.value = 'desc'
    }
    currentPage.value = 1
    fetchOrders()
}

// Handlers de eventos de tabla
const handleEditCustomer = (order: OrderListItem) => {
    selectedOrder.value = order
    showEditCustomerModal.value = true
}

const handleEditAddress = (order: OrderListItem) => {
    selectedOrder.value = order
    showEditCustomerModal.value = true
}

const handleChangeStatus = async (order: OrderListItem) => {
    const nextStatus = getNextAllowedStatus(order)

    if (!nextStatus) {
        error('No se puede cambiar el estado', 'Este pedido ya no puede avanzar más')
        return
    }

    // REGLA: delivery en ready->on_the_way requiere domiciliario
    if (order.type === 'delivery' && nextStatus === 'on_the_way' && !order.deliveryManId) {
        selectedOrder.value = order
        pendingStatusChange.value = nextStatus
        showAssignDeliveryModal.value = true
        return
    }

    // Proceder con cambio de estado
    try {
        const updatedOrder = await orderApi.updateStatus(order.id, nextStatus, undefined, order)

        // ✅ ACTUALIZACIÓN OPTIMISTA - actualizar en la lista local
        const index = orders.value.findIndex(o => o.id === order.id)
        if (index !== -1) {
            orders.value[index] = {
                ...orders.value[index],
                status: updatedOrder.status,
                allowedStatusTransitions: updatedOrder.allowedStatusTransitions,
                statusDisplayName: getOrderStatusDisplayName(updatedOrder.status),
                updatedAt: updatedOrder.updatedAt
            }
        }

        success('Estado actualizado', 5000, `Pedido cambiado a ${getOrderStatusDisplayName(nextStatus)}`)
    } catch (err: any) {
        error('Error al cambiar estado', err.message)
    }
}

const handleReturnToPreparation = async (order: OrderListItem) => {
    if (!canChangeStatus(order, 'in_preparation')) {
        error('Sin permisos', 'No tienes permiso para devolver este pedido a preparación')
        return
    }

    try {
        const updatedOrder = await orderApi.updateStatus(order.id, 'in_preparation', undefined, order)
        const index = orders.value.findIndex(o => o.id === order.id)
        if (index !== -1) {
            orders.value[index] = {
                ...orders.value[index],
                status: updatedOrder.status,
                allowedStatusTransitions: updatedOrder.allowedStatusTransitions,
                statusDisplayName: getOrderStatusDisplayName(updatedOrder.status),
                updatedAt: updatedOrder.updatedAt
            }
        }
        success('Estado actualizado', 5000, 'Pedido devuelto a En preparación')
    } catch (err: any) {
        error('Error al cambiar estado', err.message)
    }
}

const handleAssignDelivery = (order: OrderListItem) => {
    selectedOrder.value = order
    showAssignDeliveryModal.value = true
}

const handleOpenUncancelOrder = (order: OrderListItem) => {
    uncancelOrderTarget.value = order
    showUncancelOrderDialog.value = true
}

const closeUncancelOrderDialog = () => {
    showUncancelOrderDialog.value = false
    uncancelOrderTarget.value = null
}

const confirmUncancelOrder = async () => {
    const order = uncancelOrderTarget.value
    if (!order) return

    uncancelOrderLoading.value = true
    try {
        const updatedOrder = await orderApi.updateStatus(order.id, 'ready', undefined, order)
        updateOrderInList(updatedOrder)
        success('Pedido descancelado', 4000, 'El pedido quedo como Listo')
        closeUncancelOrderDialog()
    } catch (err: any) {
        error('Error al descancelar', err.message || 'No se pudo descancelar el pedido')
    } finally {
        uncancelOrderLoading.value = false
    }
}

const handleAssignDeliveryUpdated = (updatedOrder?: Order) => {
    void handleOrderUpdated(updatedOrder)
}

const handleEditType = (order: OrderListItem) => {
    selectedOrder.value = order
    showEditOrderTypeModal.value = true
}

// ✅ NUEVO: Handler para verificar pago bancario
const handleVerifyBankPayment = async (order: OrderListItem, payment: OrderBankPaymentDetail) => {
    if (verifyingPaymentIds.has(payment.id)) return
    verifyingPaymentIds.add(payment.id)

    try {
        if (payment.isVerified) {
            // Desverificar
            await bankPaymentApi.unverifyBankPayment(payment.id, order)
            success('Pago desverificado', 5000)
        } else {
            // Verificar
            await bankPaymentApi.verifyBankPayment(payment.id, undefined, order)
            success('Pago verificado', 5000)
        }

        const index = orders.value.findIndex(o => o.id === order.id)
        if (index !== -1) {
            const paymentIndex = orders.value[index].bankPayments.findIndex(p => p.id === payment.id)
            if (paymentIndex !== -1) {
                const nextVerified = !payment.isVerified
                orders.value[index].bankPayments[paymentIndex] = {
                    ...orders.value[index].bankPayments[paymentIndex],
                    isVerified: nextVerified,
                    verifiedAt: nextVerified ? new Date().toISOString() : null
                }

                if (
                    isTransferVerificationMode.value
                    && isPendingTransferInRange(order, payment)
                    && !orders.value[index].bankPayments.some(p => isPendingTransferInRange(orders.value[index], p))
                ) {
                    totalCount.value = Math.max(0, totalCount.value - 1)
                }
            }
        }
    } catch (err: any) {
        error('Error al verificar pago', err.message)
    } finally {
        verifyingPaymentIds.delete(payment.id)
    }
}

const patchOrderListAppPaymentSettled = (
    list: OrderListItem[],
    orderId: number,
    paymentId: number,
    nextSettled: boolean,
) => {
    const index = list.findIndex((o) => o.id === orderId)
    if (index === -1) return
    const paymentIndex = list[index].appPayments.findIndex((p) => p.id === paymentId)
    if (paymentIndex === -1) return
    list[index].appPayments[paymentIndex] = {
        ...list[index].appPayments[paymentIndex],
        isSettled: nextSettled,
        isSetted: nextSettled,
        settledAt: nextSettled ? new Date().toISOString() : null,
    }
}

const handleSettleAppPayment = async (order: OrderListItem, payment: OrderAppPaymentDetail) => {
    const settled = appPaymentIsSettled(payment)
    try {
        if (settled) {
            await appPaymentApi.unsettleAppPayment(payment.id, order)
            success('Liquidación removida', 5000, 'El pago por app quedó pendiente de liquidar')
        } else if (payment.expectedNetAmount != null || isWompiPayment(payment)) {
            const actualAmount = await requestActualSettlementAmount(payment.expectedNetAmount ?? payment.amount, formatCurrency, wompiSettlementOptions(payment))
            if (actualAmount == null) return
            await appPaymentApi.settleMultipleAppPayments({ paymentIds: [payment.id], actualAmount }, order)
            success('Pago liquidado', 5000, 'La consignación real fue registrada')
        } else {
            await appPaymentApi.settleAppPayment(payment.id, order)
            success('Pago liquidado', 5000, 'El pago por app fue liquidado')
        }

        const next = !settled
        patchOrderListAppPaymentSettled(orders.value, order.id, payment.id, next)
        await fetchOrders()
    } catch (err: any) {
        error(settled ? 'Error al desliquidar' : 'Error al liquidar', err.message)
    }
}

const closeRemoveBankPaymentDialog = () => {
    showRemoveBankPaymentDialog.value = false
    removeBankPaymentTarget.value = null
}

const handleRemoveBankPaymentFromList = (order: OrderListItem, payment: OrderBankPaymentDetail) => {
    removeBankPaymentTarget.value = { order, payment }
    showRemoveBankPaymentDialog.value = true
}

const confirmRemoveBankPayment = async () => {
    const t = removeBankPaymentTarget.value
    if (!t) return
    removeBankPaymentLoading.value = true
    try {
        await bankPaymentApi.deletePayment(t.payment.id, t.order)
        success('Pago eliminado', 5000, 'La transferencia fue eliminada')
        const index = orders.value.findIndex((o) => o.id === t.order.id)
        if (index !== -1) {
            const o = orders.value[index]
            const newList = [...orders.value]
            newList[index] = {
                ...o,
                bankPayments: o.bankPayments.filter((p) => p.id !== t.payment.id),
            }
            orders.value = newList
        }
        closeRemoveBankPaymentDialog()
    } catch (err: any) {
        error('Error al eliminar pago', err.message)
    } finally {
        removeBankPaymentLoading.value = false
    }
}

const closeEditBankPaymentDialog = () => {
    showEditBankPaymentDialog.value = false
    editBankPaymentTarget.value = null
    editBankPaymentAmount.value = 0
}

const handleEditBankPaymentFromList = (order: OrderListItem, payment: OrderBankPaymentDetail) => {
    editBankPaymentTarget.value = { order, payment }
    editBankPaymentAmount.value = payment.amount
    showEditBankPaymentDialog.value = true
}

const confirmEditBankPayment = async () => {
    const t = editBankPaymentTarget.value
    if (!t) return
    const amount = Number(editBankPaymentAmount.value)
    const max = maxEditBankPaymentAmount.value
    if (!Number.isFinite(amount) || amount <= 0) {
        error('Monto inválido', 'Ingresa un monto mayor a cero.')
        return
    }
    if (amount > max) {
        error('Monto inválido', `El máximo permitido es ${formatCurrency(max)}.`)
        return
    }
    editBankPaymentLoading.value = true
    try {
        const u = await bankPaymentApi.updateBankPayment(t.payment.id, amount, t.order)
        const next: OrderBankPaymentDetail = {
            ...t.payment,
            ...u,
            verifiedAt: u.verifiedAt ?? t.payment.verifiedAt ?? null,
        }
        const index = orders.value.findIndex((o) => o.id === t.order.id)
        if (index !== -1) {
            const o = orders.value[index]
            const pi = o.bankPayments.findIndex((p) => p.id === t.payment.id)
            if (pi !== -1) {
                const newPayments = [...o.bankPayments]
                newPayments[pi] = next
                const newList = [...orders.value]
                newList[index] = { ...o, bankPayments: newPayments }
                orders.value = newList
            }
        }
        success('Pago actualizado', 5000, 'El monto fue guardado')
        closeEditBankPaymentDialog()
    } catch (err: any) {
        error('Error al actualizar pago', err.message)
    } finally {
        editBankPaymentLoading.value = false
    }
}

function patchReservationDepositsInList(
    list: OrderListItem[],
    orderId: number,
    updater: (prev: ReservationDeposit[]) => ReservationDeposit[],
): OrderListItem[] {
    const idx = list.findIndex((o) => o.id === orderId)
    if (idx === -1) return list
    const o = list[idx]
    const prevDeps = o.reservationDeposits ?? []
    const nextDeps = updater(prevDeps)
    const totalDeposited = nextDeps.reduce((s, d) => s + d.amount, 0)
    const next = [...list]
    next[idx] = { ...o, reservationDeposits: nextDeps, totalDeposited }
    return next
}

const closeRemoveReservationDepositDialog = () => {
    showRemoveReservationDepositDialog.value = false
    removeReservationDepositTarget.value = null
}

const handleRemoveReservationDepositFromList = (order: OrderListItem, deposit: ReservationDeposit) => {
    removeReservationDepositTarget.value = { order, deposit }
    showRemoveReservationDepositDialog.value = true
}

const confirmRemoveReservationDeposit = async () => {
    const t = removeReservationDepositTarget.value
    if (!t) return
    removeReservationDepositLoading.value = true
    try {
        await reservationDepositApi.remove(t.deposit.id, t.order)
        success('Abono eliminado', 4000, 'El abono fue eliminado')
        reservations.value = patchReservationDepositsInList(reservations.value, t.order.id, (deps) =>
            deps.filter((d) => d.id !== t.deposit.id),
        )
        orders.value = patchReservationDepositsInList(orders.value, t.order.id, (deps) =>
            deps.filter((d) => d.id !== t.deposit.id),
        )
        closeRemoveReservationDepositDialog()
        await fetchOrders({ background: true })
        if (activeTab.value === 'reservations') await fetchReservations({ background: true })
    } catch (err: any) {
        error('Error al eliminar abono', err.message)
    } finally {
        removeReservationDepositLoading.value = false
    }
}

const closeEditReservationDepositDialog = () => {
    showEditReservationDepositDialog.value = false
    editReservationDepositTarget.value = null
    editReservationDepositAmount.value = 0
}

const handleEditReservationDepositFromList = (order: OrderListItem, deposit: ReservationDeposit) => {
    editReservationDepositTarget.value = { order, deposit }
    editReservationDepositAmount.value = deposit.amount
    showEditReservationDepositDialog.value = true
}

const confirmEditReservationDeposit = async () => {
    const t = editReservationDepositTarget.value
    if (!t) return
    const amount = Number(editReservationDepositAmount.value)
    const max = maxEditReservationDepositAmount.value
    if (!Number.isFinite(amount) || amount <= 0) {
        error('Monto inválido', 'Ingresa un monto mayor a cero.')
        return
    }
    if (amount > max) {
        error('Monto inválido', `El máximo permitido es ${formatCurrency(max)}.`)
        return
    }
    editReservationDepositLoading.value = true
    try {
        const u = await reservationDepositApi.updateAmount(t.deposit.id, amount, t.order)
        const merged: ReservationDeposit = { ...t.deposit, ...u, amount: Number(u.amount) }
        reservations.value = patchReservationDepositsInList(reservations.value, t.order.id, (deps) =>
            deps.map((d) => (d.id === merged.id ? merged : d)),
        )
        orders.value = patchReservationDepositsInList(orders.value, t.order.id, (deps) =>
            deps.map((d) => (d.id === merged.id ? merged : d)),
        )
        success('Abono actualizado', 4000, 'El monto fue guardado')
        closeEditReservationDepositDialog()
        await fetchOrders({ background: true })
        if (activeTab.value === 'reservations') await fetchReservations({ background: true })
    } catch (err: any) {
        error('Error al actualizar abono', err.message)
    } finally {
        editReservationDepositLoading.value = false
    }
}

function paidInStoreDisplayAmountForOrder(order: OrderListItem): number {
    const cap =
        order.total - sumPaymentsAmounts(order.bankPayments) - sumPaymentsAmounts(order.appPayments)
    if (typeof order.paidInStoreCashAmount === 'number' && Number.isFinite(order.paidInStoreCashAmount)) {
        return order.paidInStoreCashAmount
    }
    return Math.max(0, cap)
}

const closeRemovePaidInStoreDialog = () => {
    showRemovePaidInStoreDialog.value = false
    removePaidInStoreTarget.value = null
}

const handleRemovePaidInStoreFromList = (order: OrderListItem) => {
    removePaidInStoreTarget.value = {
        order,
        displayAmount: paidInStoreDisplayAmountForOrder(order),
    }
    showRemovePaidInStoreDialog.value = true
}

const confirmRemovePaidInStore = async () => {
    const t = removePaidInStoreTarget.value
    if (!t) return
    removePaidInStoreLoading.value = true
    try {
        const updated = await orderApi.setPaidInStoreCash(t.order.id, false, undefined, t.order)
        const u = updated as unknown as {
            paidInStoreCash?: boolean
            paidInStoreCashAt?: string | null
            paidInStoreCashAmount?: number | null
            updatedAt?: string
        }
        handlePaidInStoreUpdated({
            ...t.order,
            paidInStoreCash: Boolean(u.paidInStoreCash),
            paidInStoreCashAt: u.paidInStoreCashAt ?? null,
            paidInStoreCashAmount:
                typeof u.paidInStoreCashAmount === 'number' ? u.paidInStoreCashAmount : null,
            updatedAt: u.updatedAt ?? t.order.updatedAt,
        })
        success('Actualizado', 4000, 'Se quitó el cobro en tienda')
        closeRemovePaidInStoreDialog()
    } catch (err: any) {
        error('Error', err.message ?? 'No se pudo actualizar')
    } finally {
        removePaidInStoreLoading.value = false
    }
}

const closeEditPaidInStoreDialog = () => {
    showEditPaidInStoreDialog.value = false
    editPaidInStoreTarget.value = null
    editPaidInStoreAmount.value = 0
}

const handleEditPaidInStoreFromList = (order: OrderListItem) => {
    editPaidInStoreTarget.value = order
    const cap =
        order.total - sumPaymentsAmounts(order.bankPayments) - sumPaymentsAmounts(order.appPayments)
    const seed =
        typeof order.paidInStoreCashAmount === 'number' && Number.isFinite(order.paidInStoreCashAmount)
            ? order.paidInStoreCashAmount
            : Math.max(1, cap)
    editPaidInStoreAmount.value = cap < 1 ? 0 : Math.min(seed, cap)
    showEditPaidInStoreDialog.value = true
}

const confirmEditPaidInStore = async () => {
    const t = editPaidInStoreTarget.value
    if (!t) return
    const amount = Number(editPaidInStoreAmount.value)
    const max = maxEditPaidInStoreAmount.value
    if (!Number.isFinite(amount) || amount < 1) {
        error('Monto inválido', 'Ingresa un monto mayor a cero.')
        return
    }
    if (amount > max) {
        error('Monto inválido', `El máximo permitido es ${formatCurrency(max)}.`)
        return
    }
    editPaidInStoreLoading.value = true
    try {
        const updated = await orderApi.setPaidInStoreCash(t.id, true, amount, t)
        const u = updated as unknown as {
            paidInStoreCash?: boolean
            paidInStoreCashAt?: string | null
            paidInStoreCashAmount?: number | null
            updatedAt?: string
        }
        handlePaidInStoreUpdated({
            ...t,
            paidInStoreCash: Boolean(u.paidInStoreCash),
            paidInStoreCashAt: u.paidInStoreCashAt ?? null,
            paidInStoreCashAmount:
                typeof u.paidInStoreCashAmount === 'number' ? u.paidInStoreCashAmount : amount,
            updatedAt: u.updatedAt ?? t.updatedAt,
        })
        success('Monto actualizado', 4000, 'Efectivo en tienda guardado')
        closeEditPaidInStoreDialog()
    } catch (err: any) {
        error('Error', err.message ?? 'No se pudo actualizar')
    } finally {
        editPaidInStoreLoading.value = false
    }
}

// Handler unificado para actualización de pedidos en la lista
const updateOrderInList = (updatedOrder: Order) => {
    const orderAny = updatedOrder as any
    const index = orders.value.findIndex(o => o.id === orderAny.id)
    if (index !== -1) {
        const current = orders.value[index]
        const hasDeliveryManId = Object.prototype.hasOwnProperty.call(orderAny, 'deliveryManId')
        const hasDeliveryManName = Object.prototype.hasOwnProperty.call(orderAny, 'deliveryManName')
        const merged = {
            ...current,
            ...orderAny,
            typeDisplayName: getOrderTypeDisplayName(orderAny.type ?? current.type),
            statusDisplayName: orderAny.status != null
                ? getOrderStatusDisplayName(String(orderAny.status))
                : current.statusDisplayName,
            deliveryManId: hasDeliveryManId ? orderAny.deliveryManId : current.deliveryManId,
            deliveryManName: hasDeliveryManName ? orderAny.deliveryManName : current.deliveryManName,
            status: orderAny.status ?? current.status,
            updatedAt: orderAny.updatedAt ?? current.updatedAt
        }
        // Reemplazar array completo para garantizar reactividad en Vue
        const updated = [...orders.value]
        updated[index] = merged
        orders.value = updated
    }
}

const handleOrderTypeUpdated = (updatedOrder?: Order) => {
    if (!updatedOrder) return

    updateOrderInList(updatedOrder)

    // Limpiar estado temporal
    pendingOrderType.value = null
    originalOrderType.value = null
    pendingDeleteReservationAssociations.value = false
}

const handleTypePendingChange = (newType: 'onsite' | 'delivery' | 'reservation') => {
    if (!selectedOrder.value) return

    // Guardar tipo original si es la primera vez
    if (!originalOrderType.value) {
        originalOrderType.value = selectedOrder.value.type
    }

    // Actualizar temporalmente el tipo en la UI
    pendingOrderType.value = newType
    const index = orders.value.findIndex(o => o.id === selectedOrder.value!.id)
    if (index !== -1) {
        orders.value[index] = {
            ...orders.value[index],
            type: newType,
            typeDisplayName: getOrderTypeDisplayName(newType)
        }
        selectedOrder.value = orders.value[index]
    }
}

const handleReservationAssociatedDeleteConfirmed = () => {
    pendingDeleteReservationAssociations.value = true
}

const handleOpenCustomerModalFromType = () => {
    showEditCustomerModal.value = true
}

const handleCustomerModalClose = () => {
    // Si había un cambio de tipo pendiente y se canceló el modal de cliente
    if (pendingOrderType.value && originalOrderType.value && selectedOrder.value) {
        // Revertir el tipo
        const index = orders.value.findIndex(o => o.id === selectedOrder.value!.id)
        if (index !== -1) {
            orders.value[index] = {
                ...orders.value[index],
                type: originalOrderType.value,
                typeDisplayName: getOrderTypeDisplayName(originalOrderType.value)
            }
            selectedOrder.value = orders.value[index]
        }
        pendingOrderType.value = null
        originalOrderType.value = null
        pendingDeleteReservationAssociations.value = false
    }
    showEditCustomerModal.value = false
}

const handleOrderUpdated = async (updatedOrder?: Order) => {
    if (updatedOrder) {
        // La conversión (tipo, cliente, dirección y tarifa) ya se guardó
        // atómicamente desde EditCustomerModal. No repetir la llamada API.
        updateOrderInList(updatedOrder)
        const index = orders.value.findIndex(o => o.id === updatedOrder.id)
        if (index !== -1) {
            selectedOrder.value = orders.value[index] as OrderListItem
        }

        pendingOrderType.value = null
        originalOrderType.value = null
        pendingDeleteReservationAssociations.value = false
        showEditCustomerModal.value = false
        showAssignDeliveryModal.value = false
    } else {
        fetchOrders()
    }
}

const clearPendingStatusChange = () => {
    pendingStatusChange.value = null
}

const handleQuickBankTransfer = async (order: OrderListItem, bankId: number) => {
    try {
        const remainingAmount = orderCashToCollect(
            order.total,
            { bankPayments: order.bankPayments, appPayments: order.appPayments, reservationDeposits: order.reservationDeposits },
            { floorAtZero: true },
        )

        if (remainingAmount <= 0 || order.paidInStoreCash) {
            error('Pedido pagado', 'El pedido no tiene saldo pendiente')
            return
        }

        const created = await bankPaymentApi.createBankPayment({
            orderId: order.id,
            bankId,
            amount: remainingAmount,
        }, order)

        patchListOrderBankPayment(order.id, created)
        success('Pago bancario creado', 4000, 'Se registró el pago en el banco seleccionado')
    } catch (err: any) {
        error('Error al crear pago', err.message || 'No se pudo crear el pago bancario')
    }
}

const handleAssignDeliveryModalClose = () => {
    clearPendingStatusChange()
    showAssignDeliveryModal.value = false
}

const quickBanks = computed(() => {
    const items = remoteBranchId.value == null ? banksStore.options : remoteOptions.value?.banks || []
    return items
        .filter(b => b.active)
        .sort((a, b) => a.id - b.id)
        .slice(0, 2)
})

/** Respuesta POST /bankpayments → forma esperada en filas del listado */
const bankPaymentToListDetail = (p: BankPayment): OrderBankPaymentDetail => ({
    id: p.id,
    orderId: p.orderId,
    bankId: p.bankId,
    bankName: p.bankName,
    branchId: p.branchId,
    branchName: p.branchName,
    amount: p.amount,
    createdAt: p.createdAt,
    verifiedAt: p.verifiedAt ?? null,
    isVerified: p.isVerified,
})

const patchListOrderBankPayment = (orderId: number, created: BankPayment) => {
    const idx = orders.value.findIndex((o) => o.id === orderId)
    if (idx === -1) return
    const order = orders.value[idx]
    orders.value[idx] = {
        ...order,
        bankPayments: [...(order.bankPayments || []), bankPaymentToListDetail(created)],
    }
}

const handlePaidInStoreUpdated = (patched: OrderListItem) => {
    const idx = orders.value.findIndex((o) => o.id === patched.id)
    if (idx === -1) return
    const prev = orders.value[idx]
    orders.value[idx] = {
        ...prev,
        paidInStoreCash: patched.paidInStoreCash,
        paidInStoreCashAt: patched.paidInStoreCashAt ?? null,
        paidInStoreCashAmount:
            patched.paidInStoreCash === false
                ? null
                : typeof patched.paidInStoreCashAmount === 'number'
                  ? patched.paidInStoreCashAmount
                  : prev.paidInStoreCashAmount,
        updatedAt: patched.updatedAt,
    }
}

const patchReservationBankPayment = (orderId: number, created: BankPayment) => {
    const idx = reservations.value.findIndex((o) => o.id === orderId)
    if (idx === -1) return
    const order = reservations.value[idx]
    reservations.value[idx] = {
        ...order,
        bankPayments: [...(order.bankPayments || []), bankPaymentToListDetail(created)],
    }
}

// ===== ABONOS DE RESERVAS =====
const showDepositModal = ref(false)
const depositOrder = ref<{
    id: number
    customerName?: string
    guestName?: string
    total: number
    branchId: number
    managementVersion?: number
} | null>(null)

const handleOpenDeposit = (order: OrderListItem) => {
    depositOrder.value = {
        id: order.id,
        customerName: order.customerName ?? undefined,
        guestName: order.guestName ?? undefined,
        total: order.total,
        branchId: order.branchId,
        managementVersion: order.managementVersion,
    }
    showDepositModal.value = true
}

const handleDeposited = (deposit: ReservationDeposit) => {
    success('Abono registrado', 3000, 'El abono fue registrado correctamente')
    reservations.value = patchReservationDepositsInList(reservations.value, deposit.orderId, (deps) => [
        ...deps,
        deposit,
    ])
    orders.value = patchReservationDepositsInList(orders.value, deposit.orderId, (deps) => [...deps, deposit])
    void fetchOrders()
    if (activeTab.value === 'reservations') void fetchReservations()
}

// ===== RESERVACIONES TAB =====
const reservations = ref<OrderListItem[]>([])
const { confirmingReservations, reservationConfirmationSummary, reservationConfirmationIssues, confirmTodayReservations } = useReservationConfirmations()

const resLoading = ref(false)
const resTotalCount = ref(0)
const resCurrentPage = ref(1)
const resPageSize = ref(150)
const resSortBy = ref('prepareAt')
const resSortOrder = ref<'asc' | 'desc'>('asc')
let reservationsRequest = 0
const resSearch = ref('')
const resStatus = ref<string | null>(null)
const resPendingVerification = ref(false)
const verifyingReservationId = ref<number | null>(null)

async function sendTodayReservationConfirmations() {
    await confirmTodayReservations()
    await fetchReservations({ background: true })
}

async function verifyReservationByPhone(order: OrderListItem) {
    if (verifyingReservationId.value !== null || order.managementVersion === undefined) return
    verifyingReservationId.value = order.id
    try {
        await whatsappApi.verifyReservationByPhone(order.id, order.managementVersion, order.reservationVerification?.revision ?? 0)
        success('Reserva verificada', 4000, 'Se registró la confirmación por llamada.')
    } catch (err) {
        error('No se pudo verificar la reserva', err instanceof Error ? err.message : undefined)
    } finally {
        verifyingReservationId.value = null
        await fetchReservations({ background: true })
    }
}
const colombiaDateInput = () => todayYmd()
const resFrom = ref('')
const resTo = ref('')

const resStatusOptions = [
    { value: null, label: 'Activas (sin canceladas/entregadas)' },
    { value: '__all__', label: 'Todas' },
    { value: 'taken', label: 'Tomada' },
    { value: 'inPreparation', label: 'En preparación' },
    { value: 'ready', label: 'Lista' },
    { value: 'delivered', label: 'Entregada' },
    { value: 'cancelled', label: 'Cancelada' },
]

const resTotalPages = computed(() => Math.ceil(resTotalCount.value / resPageSize.value))
const resVisiblePages = computed(() => {
    const pages: number[] = []
    const start = Math.max(1, resCurrentPage.value - 2)
    const end = Math.min(resTotalPages.value, resCurrentPage.value + 2)
    for (let i = start; i <= end; i++) pages.push(i)
    return pages
})

// La búsqueda y el estado se filtran en el servidor ANTES de paginar.
const resFilteredItems = computed(() => reservations.value)
const onReservationSearchInput = () => {
    resCurrentPage.value = 1
    // Evita que una respuesta del término anterior se aplique durante el debounce.
    reservationsRequest++
    debouncedRefetchReservations.schedule()
}
const onReservationFilterChange = () => {
    resCurrentPage.value = 1
    debouncedRefetchReservations.cancel()
    void fetchReservations()
}

/** YYYY-MM-DD como día en Colombia (UTC-5 fijo) → instante en ISO UTC. */
const reservedColombiaDateToIsoUtc = (dateStr: string, endOfDay: boolean): string => {
    if (!dateStr) return ''
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
        const d = new Date(dateStr)
        if (endOfDay) d.setHours(23, 59, 59, 999)
        return d.toISOString()
    }
    const suffix = endOfDay ? 'T23:59:59.999-05:00' : 'T00:00:00.000-05:00'
    return new Date(`${dateStr}${suffix}`).toISOString()
}

let lastReservationsFetchedAt = 0
const fetchReservations = async (options: { background?: boolean } = {}) => {
    if (activeTab.value !== 'reservations') return
    const request = ++reservationsRequest
    const workspace = workspaceBranchId.value
    if (!options.background) resLoading.value = true
    try {
        const body: Record<string, unknown> = {
            type: 'reservation',
            page: resCurrentPage.value,
            pageSize: resPageSize.value,
            sortBy: resSortBy.value === 'prepareAt' ? 'PrepareAt'
                : resSortBy.value === 'reservedFor' ? 'ReservedFor'
                : resSortBy.value === 'createdAt' ? 'CreatedAt' : resSortBy.value,
            sortOrder: resSortOrder.value,
            // Los pedidos entregados/cancelados se excluyen ANTES del conteo y Skip/Take.
            activeReservationsOnly: resStatus.value === null,
        }
        if (resPendingVerification.value) body.pendingReservationVerification = true
        if (resStatus.value && resStatus.value !== '__all__') body.status = resStatus.value
        if (resFrom.value) body.reservedFromDate = reservedColombiaDateToIsoUtc(resFrom.value, false)
        if (resTo.value) body.reservedToDate = reservedColombiaDateToIsoUtc(resTo.value, true)
        if (resSearch.value.trim()) body.searchTerm = resSearch.value.trim()

        const response = await orderApi.searchOrders(body)
        if (request !== reservationsRequest || activeTab.value !== 'reservations' || workspace !== workspaceBranchId.value) return

        // El último elemento de la última página puede haberse entregado/cancelado.
        // Regresar a una página válida en lugar de dejar un listado vacío.
        const maxPage = Math.max(1, Math.ceil(response.totalCount / resPageSize.value))
        if (resCurrentPage.value > maxPage) {
            resCurrentPage.value = maxPage
            void fetchReservations(options)
            return
        }
        reservations.value = response.items
        resTotalCount.value = response.totalCount
        lastReservationsFetchedAt = Date.now()
    } catch (err: any) {
        if (request !== reservationsRequest || activeTab.value !== 'reservations' || workspace !== workspaceBranchId.value) return
        if (!options.background) error('Error al cargar reservas', err.message)
    } finally {
        if (request === reservationsRequest) resLoading.value = false
    }
}
const resChangePage = (page: number) => {
    if (page < 1 || page > resTotalPages.value) return
    resCurrentPage.value = page
    debouncedRefetchReservations.cancel()
    void fetchReservations()
}

const handleResSort = (field: string) => {
    if (resSortBy.value === field) {
        resSortOrder.value = resSortOrder.value === 'asc' ? 'desc' : 'asc'
    } else {
        resSortBy.value = field
        resSortOrder.value = field === 'prepareAt' || field === 'reservedFor' ? 'asc' : 'desc'
    }
    resCurrentPage.value = 1
    debouncedRefetchReservations.cancel()
    void fetchReservations()
}

const handleResQuickBankTransfer = async (order: OrderListItem, bankId: number) => {
    try {
        if ((order.bankPayments && order.bankPayments.length > 0) || (order.appPayments && order.appPayments.length > 0)) {
            error('No se puede convertir', 'El pedido ya tiene pagos registrados')
            return
        }
        const created = await bankPaymentApi.createBankPayment({ orderId: order.id, bankId, amount: order.total }, order)
        patchReservationBankPayment(order.id, created)
        success('Pago bancario creado', 4000, 'Se registró el pago en el banco seleccionado')
    } catch (err: any) {
        error('Error al crear pago', err.message || 'No se pudo crear el pago bancario')
    }
}

const clearResFilters = () => {
    resSearch.value = ''
    resStatus.value = null
    resPendingVerification.value = false
    resFrom.value = ''
    resTo.value = ''
    resCurrentPage.value = 1
    debouncedRefetchReservations.cancel()
    void fetchReservations()
}

const reservationHasAssociatedPayments = (order: OrderListItem): boolean =>
    (order.reservationDeposits?.length ?? 0) > 0 || (order.bankPayments?.length ?? 0) > 0

const closeCancelReservationDialog = () => {
    showCancelReservationDialog.value = false
    cancelReservationTarget.value = null
}

const handleCancelReservation = (order: OrderListItem) => {
    cancelReservationTarget.value = order
    showCancelReservationDialog.value = true
}

const confirmCancelReservation = async () => {
    const order = cancelReservationTarget.value
    if (!order) return
    cancelReservationLoading.value = true
    try {
        await orderApi.cancel(order.id, 'Cancelada manualmente', order)
        success('Reserva cancelada', 3000)
        await Promise.all([fetchReservations(), fetchOrders()])
        closeCancelReservationDialog()
    } catch (err: any) {
        error('Error al cancelar', err.message || 'No se pudo cancelar la reserva')
    } finally {
        cancelReservationLoading.value = false
    }
}

// Realtime notifications update the selected authorized scope. Keep edits intact;
// coalesce focus/reconnect/events without re-querying other branches.
const hasOpenEditor = computed(() => showEditCustomerModal.value || showAssignDeliveryModal.value
    || showEditOrderTypeModal.value || showDepositModal.value || showEditBankPaymentDialog.value
    || showRemoveBankPaymentDialog.value || showEditReservationDepositDialog.value
    || showRemoveReservationDepositDialog.value || showEditPaidInStoreDialog.value
    || showRemovePaidInStoreDialog.value || showUncancelOrderDialog.value
    || showCancelReservationDialog.value || showBulkUnverifyDialog.value)
let updatesTimer: ReturnType<typeof setTimeout> | null = null
let mounted = false
let refreshInFlight = false
let refreshAgain = false
let lastAutoRefreshAt = 0
async function refreshWorkspace() {
    if (!mounted || !isPageVisible.value || !isOnline.value) return
    if (hasOpenEditor.value) { pendingUpdates.value = true; return }
    if (refreshInFlight) { refreshAgain = true; return }
    refreshInFlight = true
    pendingUpdates.value = false
    try {
        await loadRemoteBranches()
        if (activeTab.value === 'reservations') await fetchReservations({ background: true })
        else await fetchOrders({ background: true })
    } finally {
        refreshInFlight = false
        lastAutoRefreshAt = Date.now()
        if (refreshAgain) {
            refreshAgain = false
            scheduleWorkspaceRefresh()
        }
    }
}
function scheduleWorkspaceRefresh() {
    if (!mounted) return
    if (hasOpenEditor.value) { pendingUpdates.value = true; return }
    if (updatesTimer) return
    const delay = Math.max(500, 1_200 - (Date.now() - lastAutoRefreshAt))
    updatesTimer = setTimeout(() => { updatesTimer = null; void refreshWorkspace() }, delay)
}
function onResumeWorkspace() {
    if (reconciliationBanks.value.length) reconciliationRevision.value++
    // A brief switch between apps does not require rereading an already fresh list.
    const lastLoaded = activeTab.value === 'reservations' ? lastReservationsFetchedAt : lastOrdersFetchedAt
    if (!pendingUpdates.value && lastLoaded && Date.now() - lastLoaded < 20_000) return
    scheduleWorkspaceRefresh()
}
function onOrderManagementChanged(event: { orderId: number; branchId?: number; originBranchId?: number | null }) {
    const workspaceId = workspaceBranchId.value
    if (!workspaceId) return
    // Legacy events with no branch metadata can only refresh a row already visible.
    if (event.branchId == null) {
        if (orders.value.some(order => order.id === event.orderId)
            || reservations.value.some(order => order.id === event.orderId)) scheduleWorkspaceRefresh()
        return
    }
    const localChange = event.branchId === workspaceId
    const remoteChange = event.originBranchId === workspaceId && event.branchId !== workspaceId

    if (remoteChange && !remoteBranches.value.some(branch => branch.id === event.branchId)) {
        // This may be the first order taken for a new destination branch.
        void loadRemoteBranches(true)
    }
    if (activeTab.value === 'reservations') {
        if (localChange) scheduleWorkspaceRefresh()
    } else if (remoteBranchId.value == null) {
        if (localChange) scheduleWorkspaceRefresh()
    } else if (remoteChange && event.branchId === remoteBranchId.value) {
        scheduleWorkspaceRefresh()
    }
}
const { isPageVisible, isOnline } = useOrderManagementUpdates(
    onOrderManagementChanged,
    onResumeWorkspace,
    (orderId) => {
        if (orders.value.some(o => o.id === orderId) || reservations.value.some(o => o.id === orderId)) pendingUpdates.value = true
    },
)
watch(hasOpenEditor, (open) => { if (!open && pendingUpdates.value) scheduleWorkspaceRefresh() })
watch(() => route.query.remoteBranchId, () => {
    const id = requestedRemoteBranch()
    if (id != null) void activateTab(`remote:${id}`)
    else if (remoteBranchId.value != null) void activateTab('orders')
})
watch(workspaceBranchId, () => {
    // Global branch changes remount MainLayout in production; invalidate pending reads as a safeguard.
    ordersRequest++; deliverymenRequest++; reservationsRequest++; branchOptionsRequest++; branchesRequest++
    debouncedRefetchReservations.cancel()
    reservations.value = []; resTotalCount.value = 0; resCurrentPage.value = 1
    remoteBranchesLoadedAt = 0; remoteBranchesLoadedFor = null
    remoteBranches.value = []; remoteOptions.value = null; orders.value = []; totalCount.value = 0
    activeTab.value = 'orders'
    void retryRemoteWorkspace()
})
async function retryRemoteWorkspace() {
    await loadRemoteBranches()
    await loadWorkspaceOptions()
    if (activeTab.value !== 'reservations') await fetchOrdersWithDeliverymen()
}
onMounted(async () => {
    mounted = true
    void loadReconciliationBanks()
    if (authStore.isSuperadmin) {
        void bankPaymentApi.getOutlookStatus(outlookWarningRequest.signal)
            .then(status => { outlookStatus.value = status || null })
            .catch(() => { outlookStatus.value = null })
    }
    const destinations = loadRemoteBranches()
    const rows = remoteBranchId.value == null ? fetchOrdersWithDeliverymen()
        : destinations.then(() => fetchOrdersWithDeliverymen())
    await Promise.allSettled([
        // Same branch scope as MainLayout/bootstrapOrderCatalog: share the
        // existing in-flight requests instead of fetching banks/apps twice.
        banksStore.ensureListLoaded(workspaceBranchId.value),
        appsStore.ensureListLoaded(workspaceBranchId.value),
        destinations, rows,
    ])
    await loadWorkspaceOptions()
})
onUnmounted(() => {
    mounted = false
    stopRunRefresh()
    outlookWarningRequest.abort()
    searchControllers.forEach(controller => controller.abort())
    searchControllers.clear()
    inFlightOrderSearches.clear()
    deliverymenOptionsRequests.clear()
    ordersRequest++; deliverymenRequest++; reservationsRequest++; branchOptionsRequest++; branchesRequest++
    debouncedRefetchOrders.cancel()
    debouncedRefetchReservations.cancel()
    if (updatesTimer) clearTimeout(updatesTimer)
})
</script>
