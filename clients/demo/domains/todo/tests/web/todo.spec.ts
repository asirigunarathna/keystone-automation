import { expect, test } from '@framework';
import { TodoFlow } from '../../flows/todo.flow';

test.describe('Todo list', () => {
  test('adds items in order', { tag: ['@smoke', '@domain:todo'] }, async ({ openPage }) => {
    const todo = await TodoFlow.open(openPage);
    await todo.addItems('Design core', 'Onboard first client');
    await expect(todo.items).toHaveText(['Design core', 'Onboard first client']);
  });

  test('marks an item as completed', { tag: ['@regression', '@domain:todo'] }, async ({ openPage }) => {
    const todo = await TodoFlow.open(openPage);
    await todo.addItems('Write ADR');
    await todo.complete('Write ADR');
    await expect(todo.item('Write ADR')).toHaveClass(/completed/);
  });
});
