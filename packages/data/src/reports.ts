import { newReportSchema, REPORT_IMAGES_MAX, type NewReport } from '@repo/types';

import { signedInUserId } from './profile';
import { gotNoAnswer, type MoniSupabase } from './supabase';

const REPORT_IMAGES_BUCKET = 'report-images';

/** `offline`: it never reached the server, so the sheet keeps the words and photos for another try. */
export type SendReportResult = { kind: 'sent' } | { kind: 'offline' } | { kind: 'failed'; message: string };

/** A photo as a JPEG. Its id names the file, so another try finds the ones already up. */
export type ReportImage = { id: string; jpeg: Uint8Array };

/** Uploads the photos, then adds one row to `reports`. Insert only: neither can be read back, so nothing is selected. */
export async function sendReport(
  supabase: MoniSupabase,
  input: NewReport,
  images: readonly ReportImage[] = [],
): Promise<SendReportResult> {
  const report = newReportSchema.parse(input);
  const userId = await signedInUserId(supabase);
  if (!userId) return { kind: 'failed', message: 'Sign in again, then try once more.' };
  const uploads = await Promise.all(
    images.slice(0, REPORT_IMAGES_MAX).map((image) => uploadImage(supabase, `${userId}/${image.id}.jpg`, image.jpeg)),
  );
  const paths: string[] = [];
  for (const upload of uploads) {
    if (typeof upload !== 'string') return upload;
    paths.push(upload);
  }
  const { error, status } = await supabase.from('reports').insert(
    report.kind === 'problem'
      ? {
          user_id: userId,
          kind: report.kind,
          message: report.message,
          context: report.context,
          ...(paths.length > 0 && { images: paths }),
        }
      : {
          user_id: userId,
          kind: report.kind,
          reason: report.reason,
          answer: report.answer,
          question: report.question,
          chat_message_id: report.chatMessageId,
          context: report.context,
        },
  );
  if (!error) return { kind: 'sent' };
  return gotNoAnswer(status) ? { kind: 'offline' } : { kind: 'failed', message: error.message };
}

/** The photo's path once the bucket holds it, or why it doesn't. */
async function uploadImage(supabase: MoniSupabase, path: string, jpeg: Uint8Array): Promise<string | SendReportResult> {
  const { error } = await supabase.storage.from(REPORT_IMAGES_BUCKET).upload(path, jpeg, { contentType: 'image/jpeg' });
  if (!error || /already exists/i.test(error.message)) return path;
  // Storage gives a status to every error a server answered with.
  return 'status' in error && error.status ? { kind: 'failed', message: error.message } : { kind: 'offline' };
}
