// Scaffold (not run): rename to {{domain}}.spec.ts with a real business rule (TQA-001).
import { expect, test } from '@framework';
// Generated calls and schemas: npm run api:client -- --spec <spec> --client <client> --domain {{domain}}

test('{{domain}} business rule <rule under test>', { tag: [{{tags}}, '@domain:{{domain}}', '@layer:L3'] }, async ({ api }) => {
  // const res = await {{domain}}Api(api).<operation>(…);
  // expect(res.body.<field>).<outcome>;
  expect(api).toBeDefined();
});
