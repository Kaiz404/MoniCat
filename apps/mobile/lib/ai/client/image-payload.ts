import * as ImageManipulator from 'expo-image-manipulator';
import type { ImagePayload } from '@repo/ai';

import { visionResize } from '@/lib/receipts/vision-size';

const JPEG_QUALITY = 0.7;

export async function buildImagePayload(imageUri: string): Promise<ImagePayload | null> {
  const uri = imageUri.trim();
  if (!uri) return null;

  if (uri.startsWith('http://') || uri.startsWith('https://')) {
    return { imageUrl: uri };
  }

  try {
    // Defensive only: `normalize-scan.ts` already caps scans.
    const actions = await visionResize(uri);
    const result = await ImageManipulator.manipulateAsync(uri, actions, {
      compress: JPEG_QUALITY,
      format: ImageManipulator.SaveFormat.JPEG,
      base64: true,
    });
    if (result.base64) {
      return { imageBase64: result.base64 };
    }
    return null;
  } catch {
    return null;
  }
}
