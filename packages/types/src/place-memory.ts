import { z } from 'zod';
import { merchantKeySchema } from './auto-add-rule';

const latitudeSchema = z.number().min(-90).max(90);
const longitudeSchema = z.number().min(-180).max(180);

/**
 * A place the user picked for a capture on the Review card, offered again for the next capture from
 * the same merchant near the same spot. `latitude`/`longitude` are where the phone was. The place's
 * own coordinates are kept only when they are the user's; a Google place keeps its `placeId`.
 */
export const placeMemorySchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  merchantKey: merchantKeySchema.nullable(),
  latitude: latitudeSchema,
  longitude: longitudeSchema,
  name: z.string().trim().min(1).max(200).nullable(),
  placeLatitude: latitudeSchema.nullable(),
  placeLongitude: longitudeSchema.nullable(),
  placeId: z.string().min(1).nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type PlaceMemory = z.infer<typeof placeMemorySchema>;
