import { describe, it, expect, vi, afterEach } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { defineComponent, h, ref } from 'vue';
import QueryBuilder from '../QueryBuilder.vue';
import FilterGroup from '../FilterGroup.vue';
import FilterCondition from '../FilterCondition.vue';

const condition = { type: 'condition', columnKey: 'temp', operator: '=', value: '' } as const;

afterEach(() => vi.restoreAllMocks());

describe('QueryBuilder v-model', () => {
  it('does not loop with a parent that stores a clone of every update', async () => {
    const updates = vi.fn();
    const tree = ref<any>({ type: 'group', operator: 'and', filters: [] });
    const Parent = defineComponent({
      setup: () => () => h(QueryBuilder, {
        modelValue: tree.value,
        'onUpdate:modelValue': (value: any) => { updates(); tree.value = structuredClone(value); }
      })
    });
    const wrapper = mount(Parent);

    wrapper.findComponent(FilterGroup).vm.$emit('update', { type: 'group', operator: 'and', filters: [condition] });
    await flushPromises();

    expect(updates).toHaveBeenCalledTimes(1);
    expect(tree.value.filters).toEqual([condition]);
  });

  it('does not re-emit when the parent changes the model', async () => {
    const wrapper = mount(QueryBuilder, { props: { modelValue: { type: 'group', operator: 'and', filters: [] } } });

    await wrapper.setProps({ modelValue: { type: 'group', operator: 'or', filters: [condition] } });
    await flushPromises();

    expect(wrapper.emitted('update:modelValue')).toBeUndefined();
  });

  it('children emit a copy, not their internal state object', async () => {
    const wrapper = mount(FilterCondition, { props: { node: { ...condition } } });
    const internal = (wrapper.vm as any).$.setupState.localNode;

    internal.value = 'x';
    (wrapper.vm as any).$.setupState.emitUpdate();
    const updates = wrapper.emitted('update')!;
    const emitted = updates[updates.length - 1][0] as any;
    internal.value = 'changed later';

    expect(emitted.value).toBe('x');
  });

  it('still emits when the user changes the group operator', async () => {
    const wrapper = mount(FilterGroup, { props: { node: { type: 'group', operator: 'and', filters: [] }, isRoot: true } });

    await wrapper.findComponent({ name: 'VSelect' }).vm.$emit('update:modelValue', 'or');

    const updates = wrapper.emitted('update')!;
    expect(updates[updates.length - 1][0]).toEqual({ type: 'group', operator: 'or', filters: [] });
  });
});
