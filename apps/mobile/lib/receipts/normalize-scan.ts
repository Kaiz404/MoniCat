import { randomUUID } from 'expo-crypto';
import { File, Paths } from 'expo-file-system';

import { resizeImageToVisionMax } from './images';

/** ML Kit results are often `content://` and already perspective-corrected, so this only copies and caps resolution. */
export async function normalizeScanUri(sourceUri: string): Promise<string> {
  const destination = new File(Paths.cache, `${randomUUID()}.jpg`);
  const source = new File(sourceUri);
  await source.copy(destination);
  return resizeImageToVisionMax(destination.uri);
}
