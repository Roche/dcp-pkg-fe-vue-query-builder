<template>
    <div class="filter-condition flex items-center gap-2 mb-2 p-2">
        <div style="width: 35%;">
            <slot name="columnDropdown" :columnKey="localNode.columnKey" :updateColumn="updateColumn"
                :columnOptions="columnOptions">
                <template v-if="columnOptions && columnOptions.length">
                    <v-select density="compact" v-model="localNode.columnKey" :items="columnOptions"
                        :label="t(`${translationPrefix}filter.label.column`)" @update:modelValue="onColumnChange"
                        hide-details item-title="label" item-value="value" />
                </template>
                <template v-else>
                    <v-text-field density="compact" v-model="localNode.columnKey"
                        :label="t(`${translationPrefix}filter.label.column`)" @input="emitUpdate" hide-details />
                </template>
            </slot>
        </div>

        <div style="width: 20%;">
            <v-select density="compact" v-model="localNode.operator" :items="operatorOptions"
                :label="t(`${translationPrefix}filter.filter`)" @update:modelValue="onOperatorChange" hide-details
                item-title="label" item-value="value" />
        </div>

        <div style="width: 35%;" class="flex gap-2">
            <template v-if="valueMode === 'range'">
                <v-text-field density="compact" :model-value="rangeValue[0]" :type="inputFieldType" hide-details
                    :label="t(`${translationPrefix}filter.value`)" @update:modelValue="setRangeValue(0, $event)" />
                <v-text-field density="compact" :model-value="rangeValue[1]" :type="inputFieldType" hide-details
                    :label="t(`${translationPrefix}filter.value`)" @update:modelValue="setRangeValue(1, $event)" />
            </template>
            <v-select v-else-if="valueMode === 'list' && hasValueOptions" density="compact" multiple chips
                :model-value="listValue" :items="selectedColumn!.valueOptions" item-title="label" item-value="value"
                :label="t(`${translationPrefix}filter.value`)" @update:modelValue="setListValue" hide-details />
            <v-combobox v-else-if="valueMode === 'list'" density="compact" multiple chips closable-chips
                :model-value="listValue" :label="t(`${translationPrefix}filter.value`)"
                @update:modelValue="setListValue" hide-details />
            <v-select v-else-if="valueMode === 'single' && hasValueOptions" density="compact" v-model="localNode.value"
                :items="selectedColumn!.valueOptions" :label="t(`${translationPrefix}filter.value`)"
                @update:modelValue="emitUpdate" hide-details item-title="label" item-value="value" />
            <v-text-field v-else-if="valueMode === 'single'" density="compact" :model-value="localNode.value ?? ''"
                :label="t(`${translationPrefix}filter.value`)" :type="inputFieldType"
                @update:modelValue="setSingleValue" hide-details />
        </div>

        <v-btn variant="plain" @click="$emit('remove')" size="small" style="width: 10%;">
            <v-icon color="primary">mdi-delete</v-icon>
        </v-btn>
    </div>
</template>

<script setup lang="ts">
import { ref, watch, computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useTranslationPrefix } from '@/composables/useTranslationPrefix';
import { useFilterOperatorList } from '@/composables/useFilterOperatorList';
import type {
    QueryBuilderColumnOption,
    QueryBuilderFilterCondition,
    QueryBuilderOperatorOption,
    QueryBuilderOperatorValue
} from '@/types/QueryBuilder';

const { t } = useI18n();
const translationPrefix = useTranslationPrefix();

// Operators that don't require a value input
const valueRequiredOperators = new Set([
    '=', '!=', '>', '<', '>=', '<=', 'contains', 'doesNotContain', 'startsWith',
    'doesNotStartWith', 'endsWith', 'doesNotEndWith', 'matches', 'between', 'notBetween', 'in', 'notIn'
]);

const columnTypeToOperatorSet: Record<string, string> = {
    string: 'string',
    integer: 'numeric',
    number: 'numeric',
    date: 'date',
    datetime: 'date',
    boolean: 'boolean',
    duration: 'numeric',
    custom: 'string',      // fallback, adjust as needed
    component: 'string'    // fallback, adjust as needed
};

function updateColumn(val: string): void {
    localNode.value.columnKey = val;
    onColumnChange();
}

const props = defineProps<{
    node: QueryBuilderFilterCondition;
    operatorType?: string;
    operatorOverrides?: any;
    columnOptions?: QueryBuilderColumnOption[];
}>();
const emit = defineEmits(['update', 'remove']);

const localNode = ref<QueryBuilderFilterCondition>(JSON.parse(JSON.stringify(props.node)));

watch(() => props.node, (val) => {
    localNode.value = JSON.parse(JSON.stringify(val));
});

// Compute operatorType based on selected column
const selectedColumn = computed(() => props.columnOptions?.find(
    column => column.value === localNode.value.columnKey
));

const computedOperatorType = computed(() => {
    return columnTypeToOperatorSet[selectedColumn.value?.type ?? 'string'] || props.operatorType || 'string';
});

const inputFieldType = computed(() => {
    const colType = selectedColumn.value?.type;
    if (colType === 'number' || colType === 'integer' || colType === 'duration') {
        return 'number';
    }
    if (colType === 'date' || colType === 'datetime') {
        return 'date';
    }
    return 'text';
});

const operatorRequiresValue = computed(() => {
    // If column has custom operators, assume they require a value unless proven otherwise
    if (selectedColumn.value?.operators?.length) {
        return true;
    }
    // Otherwise, check against the standard list
    return valueRequiredOperators.has(localNode.value.operator as string);
});

// Value shapes required by the @open-dcp/filter contract: between/notBetween → [min, max],
// in/notIn → array, numeric columns → numbers (strict `=` never matches '3' against 3).
const RANGE_OPERATORS = new Set(['between', 'notBetween']);
const LIST_OPERATORS = new Set(['in', 'notIn']);
const NUMERIC_COLUMN_TYPES = new Set(['number', 'integer', 'duration']);

type ValueMode = 'none' | 'single' | 'range' | 'list';

const valueMode = computed<ValueMode>(() => {
    if (!operatorRequiresValue.value) return 'none';
    const operator = String(localNode.value.operator);
    if (RANGE_OPERATORS.has(operator)) return 'range';
    if (LIST_OPERATORS.has(operator)) return 'list';
    return 'single';
});

const hasValueOptions = computed(() =>
    selectedColumn.value?.valueEditor === 'select' && !!selectedColumn.value.valueOptions?.length
);

const isNumericColumn = computed(() => NUMERIC_COLUMN_TYPES.has(selectedColumn.value?.type ?? ''));

function castScalar(value: unknown): unknown {
    if (value === '' || value === null || value === undefined) return '';
    if (isNumericColumn.value && typeof value === 'string') {
        const number = Number(value);
        return Number.isFinite(number) ? number : value;
    }
    return value;
}

// Older saved filters stored ranges/lists as comma-separated strings ("1,5", "a,b"); they are read here
// and only converted to the typed shape when the user edits the condition.
function toList(value: unknown): unknown[] {
    if (Array.isArray(value)) return value;
    if (value === '' || value === null || value === undefined) return [];
    if (typeof value === 'string') return value.split(',').map(part => part.trim()).filter(part => part !== '');
    return [value];
}

function toRange(value: unknown): [unknown, unknown] {
    const parts = Array.isArray(value)
        ? value
        : typeof value === 'string' && value.includes(',') ? value.split(',').map(part => part.trim()) : [value];
    return [parts[0] ?? '', parts[1] ?? ''];
}

const rangeValue = computed(() => toRange(localNode.value.value));
const listValue = computed(() => toList(localNode.value.value));

function normalizeValueShape() {
    const current = localNode.value.value;
    switch (valueMode.value) {
        case 'none':
            localNode.value.value = null;
            break;
        case 'range':
            localNode.value.value = toRange(current).map(castScalar);
            break;
        case 'list':
            localNode.value.value = toList(current).map(castScalar);
            break;
        default:
            localNode.value.value = castScalar(Array.isArray(current) ? current[0] : current);
    }
}

function setSingleValue(value: unknown) {
    localNode.value.value = castScalar(value);
    emitUpdate();
}

function setRangeValue(index: 0 | 1, value: unknown) {
    const range = toRange(localNode.value.value).map(castScalar);
    range[index] = castScalar(value);
    localNode.value.value = range;
    emitUpdate();
}

function setListValue(values: unknown[] | null) {
    localNode.value.value = (values ?? []).map(castScalar).filter(value => value !== '');
    emitUpdate();
}

function onOperatorChange() {
    normalizeValueShape();
    emitUpdate();
}

function onColumnChange() {
    normalizeValueShape();
    emitUpdate();
}

const operatorOptions = computed<QueryBuilderOperatorOption[]>(() => {
    if (selectedColumn.value?.operators?.length) {
        return selectedColumn.value.operators;
    }

    return useFilterOperatorList(
        computedOperatorType.value,
        t,
        translationPrefix.value,
        props.operatorOverrides
    );
});

watch(
    operatorOptions,
    (options) => {
        if (!options.length) {
            return;
        }

        const supportedOperators = options.map(option => option.value);
        if (!supportedOperators.includes(localNode.value.operator)) {
            localNode.value.operator = supportedOperators[0] as QueryBuilderOperatorValue;
            normalizeValueShape();
            emitUpdate();
        }
    },
    { immediate: true }
);

// Emit a copy: handing out the internal reactive object would let the parent's model and this
// component's local state share (and silently mutate) the same object.
function emitUpdate() {
    emit('update', JSON.parse(JSON.stringify(localNode.value)));
}
</script>