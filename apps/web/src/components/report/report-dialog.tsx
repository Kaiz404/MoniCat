'use client';

import { sendReport } from '@repo/data';
import { PROBLEM_MAX_LENGTH, REPORT_IMAGES_MAX, type AnswerReportReason, type NewReport } from '@repo/types';
import { Dialog, DialogBackdrop, DialogClose, DialogContent, DialogTitle } from '@ui-sdk/react/dialog';
import { Textarea } from '@ui-sdk/react/textarea';
import { Toggle, ToggleGroup } from '@ui-sdk/react/toggle';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { showToast } from '@/components/shell/shell-store';
import { moniStore } from '@/lib/moni-store';
import { reportContext } from '@/lib/report-context';
import { readReportPhoto, type ReportPhoto } from '@/lib/report-photo';
import { ReportPhotos } from './report-photos';
import './report.css';

export type ReportSubject =
  | { kind: 'problem' }
  | { kind: 'ai_answer'; answer: string; question: string | null; chatMessageId: string };

const REASONS: { id: AnswerReportReason; label: string }[] = [
  { id: 'wrong', label: "It's wrong" },
  { id: 'harmful', label: 'Harmful or offensive' },
  { id: 'other', label: 'Something else' },
];

export function ReportDialog({ subject, onClose }: { subject: ReportSubject; onClose: () => void }) {
  const route = usePathname();
  const [reason, setReason] = useState<AnswerReportReason | null>(null);
  const [words, setWords] = useState('');
  const [photos, setPhotos] = useState<ReportPhoto[]>([]);
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const ready = subject.kind === 'ai_answer' || words.trim().length > 0;

  const shown = useRef(photos);
  useEffect(() => {
    shown.current = photos;
  }, [photos]);
  useEffect(() => () => shown.current.forEach((photo) => URL.revokeObjectURL(photo.url)), []);

  async function addPhotos(files: File[]) {
    setFailure(null);
    const read = await Promise.all(files.slice(0, REPORT_IMAGES_MAX - photos.length).map(readReportPhoto));
    const added = read.filter((photo) => photo !== null);
    if (added.length < read.length) setFailure("Couldn't open that photo. Try a PNG or JPEG.");
    setPhotos((current) => [...current, ...added].slice(0, REPORT_IMAGES_MAX));
  }

  function removePhoto(id: string) {
    const gone = photos.find((photo) => photo.id === id);
    if (gone) URL.revokeObjectURL(gone.url);
    setPhotos((current) => current.filter((photo) => photo.id !== id));
  }

  async function send() {
    if (!ready || sending) return;
    setSending(true);
    setFailure(null);
    const context = reportContext(route);
    const report: NewReport = subject.kind === 'problem' ? { kind: 'problem', message: words, context } : { ...subject, reason, context };
    const result = await sendReport(moniStore().supabase, report, photos);
    if (result.kind === 'sent') {
      onClose();
      showToast({ text: 'Report sent', tone: 'done' });
      return;
    }
    setSending(false);
    setFailure(result.kind === 'offline' ? "Couldn't reach MoniCat. Check your connection and try again." : "Couldn't send it. Try again.");
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !sending && onClose()}>
      <DialogBackdrop className="scrim scrim-center" />
      <DialogContent className="dialog confirm-dialog report-dialog motion-pop" onKeyDown={(event) => event.stopPropagation()}>
        <DialogTitle className="dialog-title">{subject.kind === 'problem' ? 'Report a problem' : 'Report this answer'}</DialogTitle>
        <form
          className="report-form"
          onPaste={(event) => {
            const files = [...event.clipboardData.files].filter((file) => file.type.startsWith('image/'));
            if (subject.kind !== 'problem' || sending || files.length === 0) return;
            event.preventDefault();
            void addPhotos(files);
          }}
          onSubmit={(event) => {
            event.preventDefault();
            void send();
          }}
        >
          {subject.kind === 'ai_answer' ? (
            <ToggleGroup
              aria-label="What is wrong with it"
              className="report-reasons"
              value={reason ? [reason] : []}
              onValueChange={(next) => setReason((next[0] as AnswerReportReason | undefined) ?? null)}
            >
              {REASONS.map((option) => (
                <Toggle key={option.id} value={option.id} className="report-reason press">
                  {option.label}
                </Toggle>
              ))}
            </ToggleGroup>
          ) : (
            <>
              <label className="report-message">
                <span className="report-label">What went wrong</span>
                <Textarea autoFocus autoResize rows={4} maxLength={PROBLEM_MAX_LENGTH} value={words} onValueChange={setWords} />
              </label>
              <ReportPhotos photos={photos} disabled={sending} onAdd={(files) => void addPhotos(files)} onRemove={removePhoto} />
            </>
          )}
          {failure && (
            <p className="report-failure" role="alert">
              {failure}
            </p>
          )}
          <div className="confirm-actions">
            <DialogClose className="btn btn-sand press" disabled={sending}>
              Cancel
              <span className="kbd">Esc</span>
            </DialogClose>
            <button type="submit" className="btn btn-ink press" disabled={!ready || sending} aria-busy={sending}>
              {sending ? 'Sending' : 'Send'}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
