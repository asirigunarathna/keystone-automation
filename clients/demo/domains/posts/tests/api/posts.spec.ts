import { expect, test, z } from '@framework';
import { PostSchema } from '../../api/post.schema';

test.describe('Posts API', () => {
  test(
    'returns a post that honours the contract',
    { tag: ['@smoke', '@monitor', '@domain:posts', '@layer:L3', '@req:POST-1'] },
    async ({ api }) => {
      const res = await api.get('/posts/1', { schema: PostSchema, expectStatus: 200 });
      expect(res.body.id).toBe(1);
    },
  );

  test(
    'filters posts by user',
    { tag: ['@regression', '@domain:posts', '@layer:L3', '@req:POST-1'] },
    async ({ api }) => {
      const res = await api.get('/posts', {
        query: { userId: 1 },
        schema: z.array(PostSchema),
        expectStatus: 200,
      });
      expect(res.body.length).toBeGreaterThan(0);
      expect(res.body.every((post) => post.userId === 1)).toBe(true);
    },
  );

  test(
    'creates a post',
    { tag: ['@regression', '@domain:posts', '@layer:L3', '@req:POST-2'] },
    async ({ api }) => {
      const draft = { userId: 1, title: 'Core IP', body: 'Stable base, pluggable modules.' };
      const res = await api.post('/posts', { body: draft, schema: PostSchema, expectStatus: 201 });
      expect(res.body).toMatchObject(draft);
    },
  );
});
