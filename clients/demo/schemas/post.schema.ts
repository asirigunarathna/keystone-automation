import { z } from '@framework';

export const PostSchema = z.object({
  id: z.number().int().positive(),
  userId: z.number().int().positive(),
  title: z.string(),
  body: z.string(),
});
export type Post = z.infer<typeof PostSchema>;
