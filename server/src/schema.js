import { z } from 'zod';

export const TYPES = ['apartment', 'villa', 'duplex', 'studio', 'townhouse'];

export const featuresSchema = z.object({
  city: z.string().trim().min(1).max(80),
  district: z.string().trim().min(1).max(80),
  property_type: z.enum(TYPES),
  area_sqm: z.coerce.number().positive().max(5000),
  bedrooms: z.coerce.number().int().min(0).max(20),
  bathrooms: z.coerce.number().int().min(0).max(20),
  floor: z.coerce.number().int().min(0).max(100).default(0),
  year_built: z.coerce.number().int().min(1900).max(2100).nullish(),
  has_parking: z.coerce.boolean().default(false),
  has_elevator: z.coerce.boolean().default(false),
  has_garden: z.coerce.boolean().default(false),
  has_pool: z.coerce.boolean().default(false),
  description: z.string().max(2000).default(''),
});

export const listingSchema = featuresSchema.extend({
  title: z.string().trim().min(1).max(160),
  asking_price: z.coerce.number().positive(),
  listed_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'use YYYY-MM-DD').optional().or(z.literal('').transform(() => undefined)),
  // Optional developer/seller name. Resolved to a companies row by the store.
  company: z.string().trim().min(1).max(120).optional().or(z.literal('').transform(() => undefined)),
});
