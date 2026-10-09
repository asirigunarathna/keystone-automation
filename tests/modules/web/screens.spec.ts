import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import {
  checkScreen,
  diffScans,
  scanScreen,
  screenDefinitionSchema,
  screenElement,
  uiImpact,
  type ScreenDefinition,
} from '../../../src/modules/web';

const ORIGIN = 'http://keystone.test/';
const serve = async (page: Page, body: string) => {
  await page.route(ORIGIN, (r) => r.fulfill({ contentType: 'text/html', body: `<main>${body}</main>` }));
  await page.goto(ORIGIN);
};

const EDITOR: ScreenDefinition = {
  name: 'EditorPage',
  path: '/',
  ready: 'title',
  elements: {
    title: { role: 'heading', name: 'Draft' },
    save: { role: 'button', name: 'Save', fallbacks: [{ testId: 'save' }] },
  },
};

test('a renamed button is reported red, with the code and tests it affects (#110)', async ({
  page,
}, testInfo) => {
  await serve(page, '<h1>Draft</h1><button>Save</button>');
  const baseline = await scanScreen(page, EDITOR);
  await serve(page, '<h1>Draft</h1><button>Store</button>');
  const changes = diffScans(baseline, await scanScreen(page, EDITOR));
  expect(changes).toContainEqual({
    level: 'red',
    what: 'EditorPage.save: role button "Save" no longer matches (matched in the baseline)',
  });
  expect(changes.map((c) => c.what)).toContain('EditorPage: accessibility tree gained - button "Store"');

  // A client whose test reaches the screen through a flow.
  const client = testInfo.outputPath('client');
  const write = (rel: string, text: string) => {
    fs.mkdirSync(path.dirname(path.join(client, rel)), { recursive: true });
    fs.writeFileSync(path.join(client, rel), text);
  };
  write('domains/docs/ui/editor.generated.ts', 'export class EditorPageBase {}\n');
  write('domains/docs/ui/editor.page.ts', "import { EditorPageBase } from './editor.generated';\n");
  write('domains/docs/flows/draft.flow.ts', "import { EditorPage } from '../ui/editor.page';\n");
  write(
    'domains/docs/tests/web/draft.spec.ts',
    "import { DraftFlow } from '../../flows/draft.flow';\ntest('saves a draft', () => {});\n",
  );
  write('domains/billing/tests/web/pay.spec.ts', "test('pays an invoice', () => {});\n");
  const impact = uiImpact(client, path.join(client, 'domains/docs/ui/editor.screen.json'));
  expect(impact.code).toEqual([
    'domains/docs/ui/editor.generated.ts',
    'domains/docs/ui/editor.page.ts',
    'domains/docs/flows/draft.flow.ts',
  ]);
  expect(impact.tests).toEqual([{ file: 'domains/docs/tests/web/draft.spec.ts', titles: ['saves a draft'] }]);
});

test('a broken primary heals through a unique fallback, and the element uses it (#111)', async ({ page }) => {
  await serve(page, '<h1>Draft</h1><button data-testid="save">Store</button>');
  const [, save] = await checkScreen(page, EDITOR, 100);
  expect(save).toMatchObject({ key: 'save', status: 'healed', healedBy: { testId: 'save' } });
  await expect(screenElement(page, EDITOR, 'save')).toHaveText('Store');
});

test('an ambiguous fallback never heals', async ({ page }) => {
  await serve(
    page,
    '<h1>Draft</h1><button data-testid="save">A</button><button data-testid="save">B</button>',
  );
  const [, save] = await checkScreen(page, EDITOR, 100);
  expect(save).toMatchObject({ status: 'missing' });
});

test('screen definitions are validated (#258)', () => {
  expect(screenDefinitionSchema.parse(EDITOR).elements.save!.fallbacks).toHaveLength(1);
  expect(() => screenDefinitionSchema.parse({ ...EDITOR, ready: 'nope' })).toThrow(/ready must name/);
  expect(() => screenDefinitionSchema.parse({ ...EDITOR, elements: { save: { many: true } } })).toThrow();
});
