import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { METHODS, SHAPES } from './lib/catalogue';

const hex = z.string().regex(/^#[0-9a-f]{6}$/i);

/** One JSON file per industry. Add a file to add a category; add an entry to `models` to add a model. */
const industries = defineCollection({
  loader: glob({ pattern: '*.json', base: './src/content/industries' }),
  schema: z.object({
    order: z.number().int().positive(),
    name: z.string(),
    /** Finishes the sentence "15 models …" */
    blurb: z.string(),
    /** The object that pushes through the pins. */
    shape: z.enum(SHAPES),
    palette: z.object({ deep: hex, mid: hex, tip: hex, rim: hex }),
    models: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        description: z.string(),
        method: z.enum(METHODS),
        status: z.enum(['In Progress', 'Planned', 'Live']),
        /** Optional link to the running app. Shows an "Open" button when set. */
        url: z.url().optional(),
      }),
    ),
  }),
});

export const collections = { industries };
