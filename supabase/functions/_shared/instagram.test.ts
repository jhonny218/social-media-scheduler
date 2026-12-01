import assert from 'node:assert/strict';
import { createMediaContainer } from './instagram.ts';

// Stubs fetch for one createMediaContainer call and returns the form body it POSTed. Nothing leaves the machine.
async function postedBody(options: Parameters<typeof createMediaContainer>[2]): Promise<URLSearchParams> {
  const realFetch = globalThis.fetch;
  const realLog = console.log;
  let body: URLSearchParams | undefined;
  globalThis.fetch = (_url: string | URL | Request, init?: RequestInit) => {
    body = new URLSearchParams(init?.body as URLSearchParams);
    return Promise.resolve(new Response(JSON.stringify({ id: 'container-1' }), { status: 200 }));
  };
  console.log = () => {};
  try {
    const result = await createMediaContainer('ig-user', 'test-token', options);
    assert.equal(result.id, 'container-1');
  } finally {
    globalThis.fetch = realFetch;
    console.log = realLog;
  }
  assert.ok(body, 'fetch was not called');
  return body;
}

Deno.test('an AI-generated Reel asks Instagram for its AI label', async () => {
  const body = await postedBody({
    videoUrl: 'https://cdn.example.test/reel.mp4',
    mediaType: 'REELS',
    isAiGenerated: true,
  });
  assert.equal(body.get('is_ai_generated'), 'true');
  assert.equal(body.get('media_type'), 'REELS');
});

Deno.test('without the option the container request carries no is_ai_generated key', async () => {
  const body = await postedBody({ videoUrl: 'https://cdn.example.test/reel.mp4', mediaType: 'REELS' });
  assert.equal(body.has('is_ai_generated'), false);
});

Deno.test('isAiGenerated false sends no is_ai_generated key either', async () => {
  const body = await postedBody({ imageUrl: 'https://cdn.example.test/a.jpg', isAiGenerated: false });
  assert.equal(body.has('is_ai_generated'), false);
});
