<template>
    <div>
        <FilterGroup :node="modelValue" @update="updateFilterTree" :column-options="columnOptions" is-root>
            <template #columnDropdown="slotProps">
                <slot name="columnDropdown" v-bind="slotProps"></slot>
            </template>
        </FilterGroup>
    </div>
</template>

<script setup lang="ts">
import FilterGroup from '@/components/FilterGroup.vue';
import type { QueryBuilderColumnOption, QueryBuilderFilterGroup, QueryBuilderFilterNode } from '@/types/QueryBuilder';

const props = defineProps<{
    modelValue: QueryBuilderFilterGroup;
    columnOptions?: QueryBuilderColumnOption[];
}>();
const emit = defineEmits(['update:modelValue']);

// Only user edits are emitted. Re-emitting every incoming modelValue (the previous deep watcher) made
// parents that store a copy (clone, store action, normalizing computed setter) loop endlessly.
function updateFilterTree(newTree: QueryBuilderFilterNode) {
    emit('update:modelValue', newTree);
}
</script>