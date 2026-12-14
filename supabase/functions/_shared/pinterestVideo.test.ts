import assert from 'node:assert/strict';
import {
  clearUploadMark,
  GIVE_UP_MS,
  hasUploadMark,
  markUploaded,
  nextStep,
  PROCESSING_FAILED,
  PROCESSING_TIMED_OUT,
} from './pinterestVideo.ts';
import { getVideoStatus, startVideoUpload } from './pinterest.ts';

const T0 = Date.parse('2026-12-14T17:00:00Z');
const uploadedAt = new Date(T0).toISOString();

Deno.test('a processed video goes on to create the pin', () => {
  assert.deepEqual(nextStep('succeeded', uploadedAt, T0 + 60_000), { step: 'create-pin' });
});

Deno.test('a video Pinterest could not process fails the post', () => {
  assert.deepEqual(nextStep('failed', uploadedAt, T0 + 60_000), { step: 'fail', error: PROCESSING_FAILED });
});

Deno.test('a video still processing waits for the next run', () => {
  for (const status of ['processing', 'registered', 'something-new']) {
    assert.deepEqual(nextStep(status, uploadedAt, T0 + 5 * 60_000), { step: 'wait' });
  }
});

Deno.test('after 30 minutes of processing the post fails instead of waiting forever', () => {
  assert.deepEqual(nextStep('processing', uploadedAt, T0 + GIVE_UP_MS), { step: 'wait' });
  assert.deepEqual(nextStep('processing', uploadedAt, T0 + GIVE_UP_MS + 1), {
    step: 'fail',
    error: PROCESSING_TIMED_OUT,
  });
});

Deno.test('an unreadable upload time fails rather than waits', () => {
  assert.equal(nextStep('processing', undefined, T0).step, 'fail');
  assert.equal(nextStep('processing', 'not a date', T0).step, 'fail');
});

Deno.test('the upload mark goes on the first media item only and keeps the rest', () => {
  const media = [
    { id: 'a', url: 'https://cdn.example.test/v.mp4', type: 'video' },
    { id: 'b', url: 'https://cdn.example.test/i.jpg', type: 'image' },
  ];
  const marked = markUploaded(media, 'media-1', uploadedAt);
  assert.deepEqual(marked[0], { ...media[0], pinterestMediaId: 'media-1', pinterestUploadedAt: uploadedAt });
  assert.deepEqual(marked[1], media[1]);
  assert.equal('pinterestMediaId' in media[0], false, 'the original array is not changed');
  assert.equal(hasUploadMark(marked), true);
  assert.deepEqual(clearUploadMark(marked), media);
  assert.equal(hasUploadMark(clearUploadMark(marked)), false);
});

Deno.test('no media, or a first item without a mark, has no upload mark', () => {
  assert.equal(hasUploadMark(null), false);
  assert.equal(hasUploadMark([]), false);
  assert.equal(hasUploadMark([{ pinterestMediaId: '' }]), false);
});

// Stubs fetch; returns the URLs requested. Nothing leaves the machine.
async function withFetch<T>(
  reply: (url: string) => Response,
  run: () => Promise<T>
): Promise<{ urls: string[]; result: T }> {
  const realFetch = globalThis.fetch;
  const realLog = console.log;
  const urls: string[] = [];
  globalThis.fetch = (url: string | URL | Request) => {
    urls.push(String(url));
    return Promise.resolve(reply(String(url)));
  };
  console.log = () => {};
  try {
    return { urls, result: await run() };
  } finally {
    globalThis.fetch = realFetch;
    console.log = realLog;
  }
}

Deno.test('startVideoUpload registers and uploads, and never waits on processing', async () => {
  const { urls, result } = await withFetch(
    (url) => {
      if (url === 'https://api.pinterest.com/v5/media') {
        return new Response(JSON.stringify({ media_id: 'media-1', upload_url: 'https://upload.example.test/', upload_parameters: { key: 'k' } }));
      }
      if (url.startsWith('https://cdn.example.test/')) return new Response(new Uint8Array([1, 2, 3]));
      return new Response(null, { status: 204 });
    },
    () => startVideoUpload('token', { videoUrl: 'https://cdn.example.test/v.mp4' })
  );
  assert.deepEqual(result, { mediaId: 'media-1' });
  assert.deepEqual(urls, [
    'https://api.pinterest.com/v5/media',
    'https://cdn.example.test/v.mp4',
    'https://upload.example.test/',
  ]);
});

Deno.test('getVideoStatus reads one status, and an unreadable answer counts as processing', async () => {
  const ok = await withFetch(() => new Response(JSON.stringify({ status: 'succeeded' })), () => getVideoStatus('token', 'media-1'));
  assert.equal(ok.result, 'succeeded');
  assert.deepEqual(ok.urls, ['https://api.pinterest.com/v5/media/media-1']);
  const bad = await withFetch(() => new Response('<html>', { status: 502 }), () => getVideoStatus('token', 'media-1'));
  assert.equal(bad.result, 'processing');
});
