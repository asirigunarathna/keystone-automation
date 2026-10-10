// Scaffold (not run): rename to {{slug}}.spec.ts once flows exist and the assertion is real (TQA-001).
import { expect, step, test } from '@framework';
// import { {{Domain}}Flow } from '../../flows/{{domain}}.flow';

test('{{journey}}', { tag: [{{tags}}, '@domain:{{domain}}'] }, async ({ openPage }) => {
  // const flow = await step('Given …', '<expected>', () => {{Domain}}Flow.open(openPage));
  // await step('When …', '<expected>', () => flow.<business action>());
  // await step('Then …', '<expected>', () => expect(flow.<observable state>).<outcome>);
  expect(openPage).toBeDefined();
  expect(step).toBeDefined();
});
