import { expect, step, test } from '@framework';
import { TodoFlow } from '../../flows/todo.flow';

test.describe('Todo list', () => {
  test(
    'adds items in order',
    { tag: ['@smoke', '@monitor', '@domain:todo', '@req:TODO-1', '@tc:TC-TODO-001'] },
    async ({ openPage }) => {
      const todo = await step('Given an empty list', 'the list is open and empty', () =>
        TodoFlow.open(openPage),
      );
      await step('When two items are added', 'both items are accepted', () =>
        todo.addItems('Design core', 'Onboard first client'),
      );
      await step('Then they are listed in order', 'items appear in the order added', () =>
        expect(todo.items).toHaveText(['Design core', 'Onboard first client']),
      );
    },
  );

  test(
    'marks an item as completed',
    { tag: ['@regression', '@domain:todo', '@req:TODO-2', '@tc:TC-TODO-002'] },
    async ({ openPage }) => {
      const todo = await TodoFlow.open(openPage);
      await todo.addItems('Write ADR');
      await step('When the item is completed', 'the item is marked completed', async () => {
        await todo.complete('Write ADR');
        await expect(todo.item('Write ADR')).toHaveClass(/completed/);
      });
    },
  );
});
