'use client';

import { REPORT_IMAGES_MAX } from '@repo/types';
import { useRef, useState } from 'react';
import { Icon } from '@/components/icon';
import { ReceiptViewer } from '@/components/receipt/receipt-viewer';
import type { ReportPhoto } from '@/lib/report-photo';

/** The photos going with a report: one Add photos row, then four equal frames with the next one to fill. */
export function ReportPhotos({
  photos,
  disabled,
  onAdd,
  onRemove,
}: {
  photos: readonly ReportPhoto[];
  disabled: boolean;
  onAdd: (files: File[]) => void;
  onRemove: (id: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState<{ url: string; alt: string; origin: HTMLElement } | null>(null);
  const empty = photos.length === 0;
  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        hidden
        aria-label="Photos"
        onChange={(event) => {
          onAdd([...(event.target.files ?? [])]);
          event.target.value = '';
        }}
      />
      <div className="report-photos" data-empty={empty || undefined}>
        {photos.map((photo, index) => (
          <div key={photo.id} className="report-photo">
            <button
              type="button"
              className="report-photo-open press"
              aria-label={`Open photo ${index + 1}`}
              onClick={(event) => setOpen({ url: photo.url, alt: `Photo ${index + 1}`, origin: event.currentTarget })}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- a picked photo that lives in this tab only */}
              <img src={photo.url} alt="" />
            </button>
            <button
              type="button"
              className="report-photo-remove press"
              aria-label={`Remove photo ${index + 1}`}
              disabled={disabled}
              onClick={() => onRemove(photo.id)}
            >
              <Icon name="close" size={16} />
            </button>
          </div>
        ))}
        {photos.length < REPORT_IMAGES_MAX && (
          <button
            type="button"
            className="report-photo-add press"
            aria-label="Add photos"
            disabled={disabled}
            onClick={() => input.current?.click()}
          >
            <Icon name={empty ? 'image-outline' : 'plus'} size={empty ? 20 : 24} />
            {empty && 'Add photos'}
          </button>
        )}
      </div>
      {open && <ReceiptViewer src={open.url} alt={open.alt} name="photo" origin={open.origin} onClosed={() => setOpen(null)} />}
    </>
  );
}
