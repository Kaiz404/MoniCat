import type { ReportImage } from '@repo/data';
import { REPORT_IMAGE_MAX_EDGE } from '@repo/types';
import { randomUUID } from 'expo-crypto';
import { File } from 'expo-file-system';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

export type ReportPhoto = { id: string; uri: string; width: number; height: number };

export async function pickReportPhotos(room: number): Promise<ReportPhoto[]> {
  const picked = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: room > 1,
    selectionLimit: room,
    orderedSelection: true,
  });
  if (picked.canceled) return [];
  // Android's older pickers ignore the limit.
  return picked.assets.slice(0, room).map(({ uri, width, height }) => ({ id: randomUUID(), uri, width, height }));
}

/** Always written anew, which also drops the place and camera details a photo carries. */
export async function readReportPhoto({ id, uri, width, height }: ReportPhoto): Promise<ReportImage> {
  const tooBig = Math.max(width, height) > REPORT_IMAGE_MAX_EDGE;
  const resize = width >= height ? { width: REPORT_IMAGE_MAX_EDGE } : { height: REPORT_IMAGE_MAX_EDGE };
  const jpeg = await manipulateAsync(uri, tooBig ? [{ resize }] : [], { compress: 0.85, format: SaveFormat.JPEG });
  return { id, jpeg: await new File(jpeg.uri).bytes() };
}
