import type { ReportImage } from '@repo/data';
import { REPORT_IMAGE_MAX_EDGE } from '@repo/types';
import { containSize } from '@/lib/receipt-viewer';

export type ReportPhoto = ReportImage & { url: string };

/** The photo as a JPEG for the report, or null for a file the browser can't open. Drawn anew, which also drops the place and camera details it carries. */
export async function readReportPhoto(file: Blob): Promise<ReportPhoto | null> {
  try {
    const bitmap = await createImageBitmap(file);
    const edge = Math.min(REPORT_IMAGE_MAX_EDGE, Math.max(bitmap.width, bitmap.height));
    const size = containSize({ width: edge, height: edge }, bitmap);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(size.width);
    canvas.height = Math.round(size.height);
    const context = canvas.getContext('2d');
    if (!context) return null;
    // A JPEG has no transparency, and a clear pixel would turn black.
    context.fillStyle = 'white';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    if (!blob) return null;
    return { id: crypto.randomUUID(), jpeg: new Uint8Array(await blob.arrayBuffer()), url: URL.createObjectURL(blob) };
  } catch {
    return null;
  }
}
