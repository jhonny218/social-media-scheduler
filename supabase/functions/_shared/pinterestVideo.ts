// A Pinterest video pin is published in steps across scheduled-publisher runs (one a minute),
// because one run is cut off at about 150 seconds and Pinterest can take minutes to process
// a video. A 21 MB video on 2026-12-12 was cut off mid-wait and the post was marked failed.
//
// Run 1 uploads the video and saves Pinterest's media id on the post's first media item
// (pinterestMediaId, pinterestUploadedAt), then puts the post back to 'scheduled'.
// Each later run makes one status check: 'succeeded' creates the pin, 'failed' fails the post,
// anything else puts it back to 'scheduled' for the next run, until GIVE_UP_MS has passed.
// The ids live in the media jsonb, so no migration is needed. On failure they are removed,
// so a retry uploads the video again.

export const GIVE_UP_MS = 30 * 60 * 1000;

export const PROCESSING_FAILED = 'Pinterest could not process the video';
export const PROCESSING_TIMED_OUT = 'Pinterest was still processing the video after 30 minutes';

export interface PinterestUploadMark {
  pinterestMediaId?: string;
  pinterestUploadedAt?: string;
}

export type NextStep = 'create-pin' | 'wait' | 'fail';

// What to do after one status check of an uploaded video.
export function nextStep(
  status: string,
  uploadedAt: string | undefined,
  now: number = Date.now()
): { step: NextStep; error?: string } {
  if (status === 'succeeded') return { step: 'create-pin' };
  if (status === 'failed') return { step: 'fail', error: PROCESSING_FAILED };
  const started = uploadedAt ? new Date(uploadedAt).getTime() : NaN;
  // No readable upload time: give up rather than wait forever.
  if (!Number.isFinite(started) || now - started > GIVE_UP_MS) {
    return { step: 'fail', error: PROCESSING_TIMED_OUT };
  }
  return { step: 'wait' };
}

// The post's media with the upload mark set on the first item.
export function markUploaded<T extends object>(
  media: T[],
  mediaId: string,
  uploadedAt: string
): Array<T & PinterestUploadMark> {
  return media.map((m, i) =>
    i === 0 ? { ...m, pinterestMediaId: mediaId, pinterestUploadedAt: uploadedAt } : { ...m }
  );
}

// The post's media without any upload mark, so a retry starts with a fresh upload.
export function clearUploadMark<T extends object>(media: T[]): T[] {
  return media.map((m) => {
    const { pinterestMediaId: _id, pinterestUploadedAt: _at, ...rest } = m as T & PinterestUploadMark;
    return rest as T;
  });
}

export function hasUploadMark(media: Array<PinterestUploadMark | undefined> | null | undefined): boolean {
  return typeof media?.[0]?.pinterestMediaId === 'string' && media[0].pinterestMediaId !== '';
}
