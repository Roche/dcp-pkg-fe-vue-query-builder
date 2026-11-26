import { describe, it, expect } from 'vitest';
import { mount } from '@vue/test-utils';
import { evaluateFilterTree } from '@open-dcp/filter';
import FilterCondition from '../FilterCondition.vue';

const columnOptions = [
  { label: 'Temperature', value: 'temp', type: 'number' },
  { label: 'Name', value: 'name', type: 'string' }
];

function mountCondition(node: Record<string, unknown>) {
  return mount(FilterCondition, {
    props: { node: { type: 'condition', value: '', ...node } as any, columnOptions },
    global: { stubs: { VTextField: true, VCombobox: true } }
  });
}

const lastEmitted = (wrapper: any) => {
  const updates = wrapper.emitted('update')!;
  return updates[updates.length - 1][0] as any;
};
const selects = (wrapper: any) => wrapper.findAllComponents({ name: 'VSelect' });
const textFields = (wrapper: any) => wrapper.findAllComponents({ name: 'VTextField' });
const chooseOperator = async (wrapper: any, operator: string) => {
  await selects(wrapper)[1].vm.$emit('update:modelValue', operator);
};
const matches = (node: any, row: Record<string, unknown>) => evaluateFilterTree(node, row);

describe('FilterCondition value shapes (@open-dcp/filter contract)', () => {
  it('between on a numeric column: two inputs → [min, max] numbers that match', async () => {
    const wrapper = mountCondition({ columnKey: 'temp', operator: '=' });
    await chooseOperator(wrapper, 'between');

    expect(textFields(wrapper)).toHaveLength(2);
    await textFields(wrapper)[0].vm.$emit('update:modelValue', '1');
    await textFields(wrapper)[1].vm.$emit('update:modelValue', '5');

    const node = lastEmitted(wrapper);
    expect(node.value).toEqual([1, 5]);
    expect(matches(node, { temp: 3 })).toBe(true);
    expect(matches(node, { temp: 7 })).toBe(false);
  });

  it('= on a numeric column emits a number, so strict equality matches', async () => {
    const wrapper = mountCondition({ columnKey: 'temp', operator: '=' });

    await textFields(wrapper)[0].vm.$emit('update:modelValue', '3');

    const node = lastEmitted(wrapper);
    expect(node.value).toBe(3);
    expect(matches(node, { temp: 3 })).toBe(true);
  });

  it('in: chips → array that matches; numbers cast on numeric columns', async () => {
    const wrapper = mountCondition({ columnKey: 'temp', operator: '=' });
    await chooseOperator(wrapper, 'in');

    await wrapper.findComponent({ name: 'VCombobox' }).vm.$emit('update:modelValue', ['3', '4']);

    const node = lastEmitted(wrapper);
    expect(node.value).toEqual([3, 4]);
    expect(matches(node, { temp: 4 })).toBe(true);
    expect(matches(node, { temp: 5 })).toBe(false);
  });

  it('string columns keep string values', async () => {
    const wrapper = mountCondition({ columnKey: 'name', operator: '=' });
    await chooseOperator(wrapper, 'notIn');

    await wrapper.findComponent({ name: 'VCombobox' }).vm.$emit('update:modelValue', ['a', 'b']);

    const node = lastEmitted(wrapper);
    expect(node.value).toEqual(['a', 'b']);
    expect(matches(node, { name: 'c' })).toBe(true);
  });

  it('reads old comma-separated values without rewriting them on open', async () => {
    const wrapper = mountCondition({ columnKey: 'temp', operator: 'between', value: '1,5' });

    expect(textFields(wrapper).map((field: any) => field.attributes('model-value'))).toEqual(['1', '5']);
    expect(wrapper.emitted('update')).toBeUndefined();

    await textFields(wrapper)[1].vm.$emit('update:modelValue', '6');
    expect(lastEmitted(wrapper).value).toEqual([1, 6]);
  });

  it('switching to an operator without value clears it, and back to single takes the first value', async () => {
    const wrapper = mountCondition({ columnKey: 'temp', operator: 'between', value: [1, 5] });

    await chooseOperator(wrapper, 'isNull');
    expect(lastEmitted(wrapper).value).toBeNull();

    await wrapper.setProps({ node: { type: 'condition', columnKey: 'temp', operator: 'between', value: [2, 5] } });
    await chooseOperator(wrapper, '>');
    expect(lastEmitted(wrapper).value).toBe(2);
  });
});
