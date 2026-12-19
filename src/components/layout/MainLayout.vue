<!-- src/components/layout/MainLayout.vue -->
<template>
	<div class="h-dvh overflow-hidden bg-gray-50 flex">
		<!-- Sidebar -->
		<Sidebar :is-open="sidebarOpen" @close="sidebarOpen = false" />

		<!-- Main content -->
		<div :class="mainContentClasses" class="flex flex-col flex-1 min-w-0 min-h-0">
			<!-- Top navigation -->
			<TopNavigation class="shrink-0" @toggle-sidebar="sidebarOpen = !sidebarOpen" />

			<!-- Page content -->
			<main ref="contentElement" class="flex-1 min-h-0 overflow-x-hidden bg-gray-50"
				:class="[{ 'px-6': !noCard }, noCard || ordersListOwnsScroll ? 'overflow-hidden' : 'overflow-y-auto']">
				<div :class="noCard ? 'h-full min-h-0 overflow-hidden' : ' mx-auto h-full flex flex-col'">
					<!-- Page header -->


					<!-- Page content wrapper -->
					<div :class="[noCard ? 'contents' : 'bg-white shadow-sm rounded-2xl p-6 border border-gray-200 flex-1',
						{ 'min-h-0': ordersListOwnsScroll }]">
						<RouterView v-slot="{ Component, route: childRoute }">
							<component :is="Component" :key="getRouteViewKey(childRoute.path, childRoute.fullPath, branchContext.revision)" />
						</RouterView>
					</div>
				</div>
			</main>
		</div>

		<!-- Mobile sidebar overlay -->
		<div v-if="sidebarOpen" class="fixed inset-0 z-40 lg:hidden" @click="sidebarOpen = false">
			<div class="fixed inset-0 bg-gray-600 bg-opacity-75"></div>
		</div>

		<!-- Floating Action Button (FAB) for Quick Order -->
		<button v-if="canTakeOrders && !isOrdersPage && !hideQuickOrder" @click="navigateToNewOrder"
			class="fixed bottom-6 right-6 z-40 w-14 h-14 bg-emerald-600 hover:bg-emerald-700 text-white rounded-full shadow-lg hover:shadow-xl transition-all duration-200 flex items-center justify-center group"
			title="Nuevo Pedido">
			<PlusIcon class="w-6 h-6" />
			<span
				class="absolute right-full mr-3 bg-gray-900 text-white text-xs py-1 px-2 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
				Nuevo Pedido
			</span>
		</button>

	</div>
</template>

<script setup lang="ts">
import { ref, computed, nextTick, onBeforeUnmount, onMounted, watch } from 'vue';
import { RouterView, useRoute, useRouter } from 'vue-router';
import { getRouteViewKey } from '@/utils/routeViewKey';
import { mediaPreviewLabel } from '@/utils/whatsappInbox';
import { useAuthStore } from '@/store/auth';
import { authApi } from '@/services/MainAPI/authApi';
import { useWhatsAppStore } from '@/store/whatsapp';
import { useBranchContextStore } from '@/store/branchContext';
import { bootstrapOrderCatalog } from '@/utils/orderCatalogBootstrap';
import { UserRole } from '@/types/auth';
import Sidebar from '@/components/layout/Sidebar.vue';
import TopNavigation from '@/components/layout/TopNavigation.vue';
import { PlusIcon } from '@heroicons/vue/24/outline';
import { createTrackingAlertDeduplicator, type TrackingAlertNotification } from '@/utils/trackingEvidence';
import { useToast } from '@/composables/useToast';
import { useNotifications } from '@/composables/useNotifications';
import { useNotificationSound } from '@/composables/useNotificationSound';
import { useSignalR } from '@/composables/useSignalR';
import { useNetworkActivityManager } from '@/composables/useNetworkActivityManager';
import { ORDERS_SIGNALR_HUB_URL, WHATSAPP_SIGNALR_HUB_URL } from '@/config/signalr';
import type { WhatsAppRealtimeMessagePayload } from '@/types/whatsapp';

interface Props {
	pageTitle?: string;
	noCard?: boolean; // ✅ Nuevo prop para mostrar contenido sin el card wrapper
	hideQuickOrder?: boolean;
}

const props = withDefaults(defineProps<Props>(), { noCard: undefined, hideQuickOrder: undefined });
const route = useRoute();
const noCard = computed(() => props.noCard ?? route.meta.noCard === true);
const ordersListOwnsScroll = computed(() => route.name === 'OrdersList');
const hideQuickOrder = computed(() => props.hideQuickOrder ?? route.meta.hideQuickOrder === true);
const router = useRouter();
const authStore = useAuthStore();
const whatsappStore = useWhatsAppStore();
const branchContext = useBranchContextStore();
const { addToast } = useToast();
const { permission, requestPermission, notify } = useNotifications();
const { playWhatsAppMessageSound } = useNotificationSound();
const { on: onWhatsAppSignalR, off: offWhatsAppSignalR, connectionState: whatsAppConnectionState } = useSignalR(WHATSAPP_SIGNALR_HUB_URL);
const { on: onOrdersSignalR, off: offOrdersSignalR } = useSignalR(ORDERS_SIGNALR_HUB_URL);
const { isPageVisible, isUserActive, lastUserActivityAt } = useNetworkActivityManager();

const SESSION_ACTIVITY_INTERVAL_MS = 60_000;
let sessionActivityTimer: number | undefined;
let lastSessionActivitySentAt = 0;
watch(lastUserActivityAt, () => {
    if ((!authStore.isAdmin && !authStore.isSuperadmin) || sessionActivityTimer !== undefined) return;
    const delay = Math.max(0, lastSessionActivitySentAt + SESSION_ACTIVITY_INTERVAL_MS - Date.now());
    sessionActivityTimer = window.setTimeout(() => {
        sessionActivityTimer = undefined;
        if (!authStore.isAuthenticated || Date.now() - lastUserActivityAt.value > SESSION_ACTIVITY_INTERVAL_MS) return;
        lastSessionActivitySentAt = Date.now();
        void authApi.recordActivity().catch(() => {});
    }, delay);
});
onBeforeUnmount(() => {
    if (sessionActivityTimer !== undefined) window.clearTimeout(sessionActivityTimer);
});

const sidebarOpen = ref(false);
const contentElement = ref<HTMLElement>();
const scrollPositions = new Map<string, number>();
watch(() => route.path, async (path, previous) => {
	if (contentElement.value) scrollPositions.set(previous, contentElement.value.scrollTop);
	await nextTick();
	if (route.path === path && contentElement.value) contentElement.value.scrollTop = scrollPositions.get(path) ?? 0;
});
let whatsAppPollingId: number | undefined;
let catalogPrefetchId: number | undefined;
let previousWhatsAppLatestMessageAt: string | null = null;
let whatsAppSummaryInitialized = false;
let lastWhatsAppSummaryRefreshAt = 0;

const mainContentClasses = computed(() => [
	'flex flex-col flex-1 min-w-0 transition-all duration-300 ease-in-out',
	sidebarOpen.value ? 'ml-64' : 'ml-0'
]);



// Check if user can take orders
const canTakeOrders = computed(() => {
	const userRole = authStore.userRole;
	if (!userRole) return false;
	const allowedRoles = [UserRole.SUPERADMIN, UserRole.ADMIN, UserRole.CASHIER];
	return allowedRoles.some(role => role === userRole);
});

// Check if we're on orders page (don't show FAB there)
const isOrdersPage = computed(() => {
	return route.path.startsWith('/orders');
});

const isWhatsAppPage = computed(() => {
	return route.path.startsWith('/whatsapp');
});

const canReviewPayments = computed(() => authStore.isAdmin || authStore.isSuperadmin);

interface PaymentReviewRequiredPayload {
	branchId: number;
	orderId: number;
	paymentAttemptId: number;
	reason: string;
}

function handlePaymentReviewRequired(payload: PaymentReviewRequiredPayload) {
	if (!canReviewPayments.value || !payload?.orderId) return;
	addToast({
		title: `Pago del pedido #${payload.orderId} requiere revisión`,
		message: payload.reason || 'El pago no pudo aprobarse automáticamente.',
		variant: 'warning',
		duration: 0,
		actions: [{
			label: 'Revisar',
			action: () => void router.push(`/branches/${payload.branchId}?section=payment-integrations`),
		}],
	});
	if (permission.value === 'granted') {
		notify('Pago pendiente de revisión', {
			body: `Pedido #${payload.orderId}`,
			tag: `payment-review-${payload.paymentAttemptId}`,
		});
	}
}

const acceptTrackingAlert = createTrackingAlertDeduplicator();
function handleTrackingAlert(payload: TrackingAlertNotification) {
  if (!canReviewPayments.value || !acceptTrackingAlert(payload, String(authStore.user?.id ?? ''))) return;
  addToast({ title: payload.title || 'Seguimiento pendiente de revisión',
    message: payload.message, variant: 'warning', duration: 0,
    actions: [{ label: 'Revisar seguimiento', action: () => void router.push('/delivery-incidents') }],
  });
  if (permission.value === 'granted') notify('Seguimiento pendiente de revisión', {
    body: payload.title, tag: `tracking-alert-${payload.branchId}-${payload.alertId}`,
  });
}

// Navigate to new order
const navigateToNewOrder = () => {
	router.push('/orders/new');
};

// Catálogo para pedidos: precarga una vez por sesión. En detalle de sucursal no compite con GET /Branches/:id.
function isBranchDetailPath(path: string) {
	return /^\/branches\/\d+(\/|$)/.test(path);
}

function prefetchOrderCatalog() {
	if (!authStore.isAuthenticated || !canTakeOrders.value) return;
	void bootstrapOrderCatalog(
		authStore.userRole,
		authStore.isSuperadmin ? branchContext.selectedBranchId : authStore.branchId,
	);
}

async function refreshWhatsAppUnreadSummary(options?: { notifyNewMessages?: boolean }) {
	if (!authStore.isAuthenticated || !canTakeOrders.value) return;
	const now = Date.now();
	if (now - lastWhatsAppSummaryRefreshAt < 5000) return;
	lastWhatsAppSummaryRefreshAt = now;

	try {
		await whatsappStore.ensureStatus(10 * 60_000);
		if (!whatsappStore.enabled) return;

		const previousLatest = previousWhatsAppLatestMessageAt;
		const previousTotal = whatsappStore.unreadTotal;
		const summary = await whatsappStore.fetchUnreadSummary();
		const currentLatest = summary.latestMessageAt ?? null;
		const hasNewUnread =
			whatsAppSummaryInitialized
			&& !!currentLatest
			&& currentLatest !== previousLatest
			&& summary.totalUnread > previousTotal;

		previousWhatsAppLatestMessageAt = currentLatest;
		whatsAppSummaryInitialized = true;

		if (!options?.notifyNewMessages || !hasNewUnread) return;

		void playWhatsAppMessageSound().catch(() => {});
		if (permission.value === 'granted') {
			notify('Conversaciones sin leer en WhatsApp', {
				body: `${summary.unreadConversations} conversación(es) sin leer`,
				tag: `whatsapp-${currentLatest}`,
				onClick: () => void router.push({ name: 'WhatsApp' }),
			});
		}
	} catch (error) {
		console.error('Error al consultar no leídos de WhatsApp:', error);
	}
}

function handleWhatsAppRealtimeMessage(payload: WhatsAppRealtimeMessagePayload) {
	if (!authStore.isAuthenticated || !canTakeOrders.value || !payload?.message?.id) return;
	const { message, conversation } = payload;
	if (message.direction !== 'inbound') return;

	if (!isWhatsAppPage.value) {
		whatsappStore.applyRealtimeMessage(payload, null);
	}
	if (message.isUpdate || message.isHistorical || message.hiddenSource) return;
	previousWhatsAppLatestMessageAt = message.timestamp;
	whatsAppSummaryInitialized = true;

	void playWhatsAppMessageSound().catch(() => {});
	if (permission.value === 'granted') {
		const name = conversation?.contactName || conversation?.customerName || conversation?.whatsAppUsername || conversation?.phoneNumber;
		const text = message.textBody?.replace(/\s+/g, ' ').trim();
		const characters = Array.from(text || (message.type === 'text' ? 'Mensaje recibido' : mediaPreviewLabel(message.type)));
		const body = characters.length > 120 ? `${characters.slice(0, 119).join('').trimEnd()}…` : characters.join('');
		notify(name ? `WhatsApp · ${name}` : 'Nuevo mensaje de WhatsApp', {
			body,
			tag: `whatsapp-${message.id}`,
			onClick: () => void router.push({ name: 'WhatsApp', query: { conversationId: message.conversationId } }),
		});
	}
}

function startWhatsAppUnreadPolling() {
	if (!authStore.isAuthenticated || !canTakeOrders.value || whatsAppPollingId) return;

	void refreshWhatsAppUnreadSummary({ notifyNewMessages: false });
	if (permission.value === 'default') {
		void requestPermission();
	}

	whatsAppPollingId = window.setInterval(() => {
		if (!isPageVisible.value || !isUserActive.value) return;
		void refreshWhatsAppUnreadSummary({ notifyNewMessages: true });
	}, 10 * 60_000);
}

function stopWhatsAppUnreadPolling() {
	if (whatsAppPollingId) {
		window.clearInterval(whatsAppPollingId);
		whatsAppPollingId = undefined;
	}
}

onMounted(() => {
	if (!authStore.isAuthenticated || !canTakeOrders.value) {
		return;
	}
	onWhatsAppSignalR('WhatsAppMessageCreated', handleWhatsAppRealtimeMessage);
	if (canReviewPayments.value) {
    onOrdersSignalR('PaymentReviewRequired', handlePaymentReviewRequired);
    onOrdersSignalR('DeliveryTrackingAlertChanged', handleTrackingAlert);
  }
	startWhatsAppUnreadPolling();
	// En detalle de sucursal, el GET /Branches/:id es pesado; retrasar el prefetch evita competir por red/DB.
	if (isBranchDetailPath(route.path)) {
		catalogPrefetchId = window.setTimeout(() => prefetchOrderCatalog(), 2000);
		return;
	}
	prefetchOrderCatalog();
});

onBeforeUnmount(() => {
	window.clearTimeout(catalogPrefetchId);
	offWhatsAppSignalR('WhatsAppMessageCreated', handleWhatsAppRealtimeMessage);
	offOrdersSignalR('PaymentReviewRequired', handlePaymentReviewRequired);
  offOrdersSignalR('DeliveryTrackingAlertChanged', handleTrackingAlert);
	stopWhatsAppUnreadPolling();
});

watch(whatsAppConnectionState, (state, previous) => {
	if (state === 'connected' && previous && previous !== 'connected') {
		void refreshWhatsAppUnreadSummary({ notifyNewMessages: false });
	}
});

watch([isPageVisible, isUserActive], ([visible, active], [wasVisible, wasActive]) => {
	if (visible && active && (!wasVisible || !wasActive)) {
		void refreshWhatsAppUnreadSummary({ notifyNewMessages: false });
	}
});
</script>
