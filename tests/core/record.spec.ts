import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT } from '../../src/core';

test('a recording becomes a screen definition, flow and traced test case; non user-facing locators are flagged (#107)', ({}, t) => {
  const out = t.outputPath('clients');
  const res = spawnSync(
    'node',
    [
      path.join(PROJECT_ROOT, 'scripts/record.mjs'),
      'convert',
      '--from',
      path.join(PROJECT_ROOT, 'tests/core/fixtures/record/todo.codegen.ts'),
      '--client',
      'x',
      '--domain',
      'todo',
      '--name',
      'completes a task',
      '--req',
      'TODO-3',
      '--tc',
      'TC-1',
      '--screen',
      'TodoPage',
      '--out',
      out,
    ],
    { encoding: 'utf8' },
  );
  expect(res.status).toBe(0);
  expect(res.stdout).toContain(
    "flagged (not user-facing locators, AUT-002 — replace by hand):\n  - getByTestId('todo-item').locator('.destroy')",
  );
  const base = path.join(out, 'x/domains/todo');
  const screen = JSON.parse(fs.readFileSync(path.join(base, 'ui/todo.screen.json'), 'utf8'));
  expect(screen).toMatchObject({ name: 'TodoPage', path: '/todomvc/#/', ready: 'whatNeedsToBeDone' });
  expect(screen.elements).toEqual({
    whatNeedsToBeDone: { placeholder: 'What needs to be done?' },
    todoTitle: { testId: 'todo-title', optional: true },
    toggleTodo: { role: 'checkbox', name: 'Toggle Todo', optional: true },
  });
  const spec = fs.readFileSync(path.join(base, 'tests/web/completes-a-task.spec.ts'), 'utf8');
  expect(spec).toContain("'@req:TODO-3', '@tc:TC-1'");
  expect(spec).toContain("todo title shows 'Review the recording'");
  expect(fs.readFileSync(path.join(base, 'flows/completes-a-task.flow.ts'), 'utf8')).toContain(
    'fillWhatNeedsToBeDone(value: string)',
  );
});
