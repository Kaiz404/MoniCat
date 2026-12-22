import { appIconUploads, type UploadedIcons } from '@repo/data';

import { imageUploadMMKV } from '@/lib/mmkv/image-uploads';
import { getUserId, supabase } from '@/lib/supabase/client';

const UPLOADED_KEY = 'uploaded_app_icons';

function readUploaded(): Record<string, string> {
  try {
    return JSON.parse(imageUploadMMKV.getString(UPLOADED_KEY) ?? '{}') as Record<string, string>;
  } catch {
    return {};
  }
}

const uploaded: UploadedIcons = {
  get: (path) => readUploaded()[path],
  set: (path, fingerprint) => imageUploadMMKV.set(UPLOADED_KEY, JSON.stringify({ ...readUploaded(), [path]: fingerprint })),
};

const upload = appIconUploads(supabase, uploaded);

/** Fire and forget: never throws. */
export async function keepAppIconOnline(packageName: string, iconUri: string): Promise<void> {
  try {
    const userId = await getUserId();
    if (userId) await upload(userId, packageName, iconUri);
  } catch {
    // Best effort; the wallet still shows the icon from the phone.
  }
}
