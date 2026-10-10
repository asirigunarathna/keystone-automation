import { expect, step, test } from '@framework';
import { CompletesARecordedTaskFlow } from '../../flows/completes-a-recorded-task.flow';

// Converted from a recording (#107): review step titles and expected results before merging.
test(
  'completes a recorded task',
  { tag: ['@regression', '@domain:todo', '@req:TODO-3', '@tc:TC-TODO-003'] },
  async ({ openPage }) => {
    const flow = await step('Given the screen is open', 'it is ready for input', () =>
      CompletesARecordedTaskFlow.open(openPage),
    );
    await step('When they click what needs to be done', 'the action is accepted', () =>
      flow.clickWhatNeedsToBeDone(),
    );
    await step(
      "When they fill what needs to be done with 'Review the recording'",
      'the action is accepted',
      () => flow.fillWhatNeedsToBeDone('Review the recording'),
    );
    await step("When they press what needs to be done with 'Enter'", 'the action is accepted', () =>
      flow.pressWhatNeedsToBeDone('Enter'),
    );
    await step(
      "Then todo title shows 'Review the recording'",
      "todo title shows 'Review the recording'",
      () => expect(flow.todoTitle).toHaveText('Review the recording'),
    );
    await step('When they check toggle todo', 'the action is accepted', () => flow.checkToggleTodo());
    await step('Then toggle todo is checked', 'toggle todo is checked', () =>
      expect(flow.toggleTodo).toBeChecked(),
    );
  },
);
