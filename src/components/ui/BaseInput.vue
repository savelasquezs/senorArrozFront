<template>
	<div :class="labelPosition === 'left' && label ? 'grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2 gap-y-1' : 'space-y-1'">
		<!-- Label -->
		<label v-if="label" :for="inputId" :class="labelClass">
			{{ label }}
			<span v-if="required" class="text-red-500 ml-1">*</span>
		</label>

		<!-- Input wrapper -->
		<div class="relative">
			<BaseTimePicker v-if="type === 'time' || type === 'datetime-local'" v-model="inputValue"
				:input-id="inputId" :label="ariaLabel || label" :placeholder="placeholder" :required="required" :disabled="disabled"
				:invalid="!!error" :with-date="type === 'datetime-local'" :compact="size === 'sm'" />
			<input v-else :id="inputId" :type="type" v-model="inputValue" :placeholder="placeholder" :required="required" :aria-label="ariaLabel"
				:aria-invalid="!!error" :aria-describedby="error || hint ? inputId + '-description' : undefined"
				:disabled="disabled" :class="inputClasses" @blur="onBlur" @focus="onFocus" :minlength="minlength"
				:maxlength="maxlength" :min="min" :max="max" :step="step" :inputmode="inputmode" @keyup.enter="onEnter" />
			<div v-if="$slots.icon"
				class="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400">
				<slot name="icon" />
			</div>
			<div v-if="$slots.append"
				class="absolute inset-y-0 right-0 pr-3 flex items-center  text-gray-400">
				<slot name="append" />
			</div>
			<div v-if="$slots.prepend"
				class="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400">
				<slot name="prepend" />
			</div>
		</div>

		<!-- Error & Hint -->
		<p v-if="error" :id="inputId + '-description'" class="text-sm text-red-700" :class="{ 'col-start-2': labelPosition === 'left' && label }">{{ error }}</p>
		<p v-else-if="hint" :id="inputId + '-description'" class="text-sm text-gray-500" :class="{ 'col-start-2': labelPosition === 'left' && label }">{{ hint }}</p>
	</div>
</template>

<script setup lang="ts">
import { computed, useSlots, useId } from 'vue'
import BaseTimePicker from './BaseTimePicker.vue'

interface Props {
	// Aceptamos string | number | null para modelValue
	modelValue: string | number | null;
	type?: string;
	/** `sm`: compacto · `lg`: más alto (modales de monto). */
	size?: 'md' | 'sm' | 'lg';
	label?: string;
	labelPosition?: 'top' | 'left';
	ariaLabel?: string;
	placeholder?: string;
	required?: boolean;
	disabled?: boolean;
	error?: string;
	hint?: string;
	minlength?: number;
	maxlength?: number;
	min?: number;
	max?: number;
	step?: number | string;
	inputmode?: 'none' | 'text' | 'decimal' | 'numeric' | 'tel' | 'search' | 'email' | 'url';
}

const props = withDefaults(defineProps<Props>(), {
	type: 'text',
	size: 'md',
	labelPosition: 'top',
	required: false,
	disabled: false,
	minlength: 0,
	maxlength: 100,
});

const labelClass = computed(() =>
	props.size === 'sm'
		? 'block text-xs font-medium text-gray-600'
		: 'block text-sm font-medium text-gray-700',
)

const emit = defineEmits<{
	(e: 'update:modelValue', value: string | number | null): void;
	(e: 'blur', event: FocusEvent): void;
	(e: 'focus', event: FocusEvent): void;
	(e: 'enter', event: KeyboardEvent): void;
}>();

const inputId = useId();
const slots = useSlots();

/**
 * inputValue es siempre string para el input HTML, pero en su setter
 * convertimos y emitimos string | number | null según props.type.
 */
const inputValue = computed({
	get: () => (props.modelValue === undefined || props.modelValue === null) ? '' : String(props.modelValue),
	set: (val: string) => {
		if (props.type === 'number') {
			// '' => null, otherwise Number(...)
			const parsed = val === '' ? null : Number(val);

			if (typeof parsed === 'number' && !Number.isNaN(parsed)) {
				// Validar min/max
				let finalValue = parsed;

				if (props.min !== undefined && parsed < props.min) {
					finalValue = props.min;
				}
				if (props.max !== undefined && parsed > props.max) {
					finalValue = props.max;
				}

				emit('update:modelValue', finalValue);
			} else {
				emit('update:modelValue', null);
			}
		} else {
			emit('update:modelValue', val);
		}
	}
});

const inputClasses = computed(() => {
	let sizing: string
	if (props.size === 'sm') {
		sizing = 'px-2 py-1.5 text-xs rounded-md focus:ring-1 focus:ring-offset-0'
	} else if (props.size === 'lg') {
		sizing = 'px-4 py-3 text-base rounded-xl focus:ring-2 focus:ring-offset-1'
	} else {
		sizing = 'px-3 py-2 sm:text-sm rounded-xl focus:ring-2 focus:ring-offset-1'
	}
	const base = `block w-full border shadow-sm focus:outline-none transition-colors ${sizing}`;
	const hasIcon = !!slots.icon
		? props.size === 'sm'
			? 'pl-8'
			: props.size === 'lg'
				? 'pl-11'
				: 'pl-10'
		: '';

	if (props.error) {
		return `${base} ${hasIcon} border-red-300 text-red-900 placeholder-red-300 focus:ring-red-500 focus:border-red-500`;
	}

	return `${base} ${hasIcon} border-gray-300 focus:ring-[#009966] focus:border-[#009966]`;
});

function onBlur(e: FocusEvent) {
	emit('blur', e);
}
function onFocus(e: FocusEvent) {
	emit('focus', e);
}
function onEnter(e: KeyboardEvent) {
	emit('enter', e);
}
</script>
