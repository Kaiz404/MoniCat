import { Image } from 'react-native';

/** Longer-edge cap for on-device vision; avoids OOM and timeouts on huge photos. */
export const VISION_MAX_EDGE_PX = 1024;

/** The resize that fits a photo's longer edge under the cap; empty when it already fits. */
export async function visionResize(uri: string): Promise<{ resize: { width?: number; height?: number } }[]> {
  const { width, height } = await Image.getSize(uri);
  if (Math.max(width, height) <= VISION_MAX_EDGE_PX) return [];
  return [{ resize: width >= height ? { width: VISION_MAX_EDGE_PX } : { height: VISION_MAX_EDGE_PX } }];
}
