import assert from 'node:assert/strict';
import { createMediaContainer, INSTAGRAM_REFRESH_URL, refreshLongLivedToken } from './instagram.ts';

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

// Stubs fetch for one refreshLongLivedToken call and returns the URL it requested.
async function refreshWith(reply: unknown): Promise<{ url: URL; result?: { accessToken: string; expiresIn: number }; error?: Error }> {
  const realFetch = globalThis.fetch;
  let requested: URL | undefined;
  globalThis.fetch = (url: string | URL | Request) => {
    requested = new URL(String(url));
    return Promise.resolve(new Response(JSON.stringify(reply), { status: 200 }));
  };
  try {
    const result = await refreshLongLivedToken('IGAA-old-token');
    return { url: requested!, result };
  } catch (error) {
    return { url: requested!, error: error as Error };
  } finally {
    globalThis.fetch = realFetch;
  }
}

Deno.test('token renewal uses Instagram Login\'s refresh endpoint, not the Facebook exchange', async () => {
  const { url } = await refreshWith({ access_token: 'IGAA-new', token_type: 'bearer', expires_in: 5183944 });
  assert.equal(`${url.origin}${url.pathname}`, INSTAGRAM_REFRESH_URL);
  assert.equal(url.hostname, 'graph.instagram.com');
  assert.equal(url.pathname, '/refresh_access_token');
  assert.equal(url.searchParams.get('grant_type'), 'ig_refresh_token');
  assert.equal(url.searchParams.get('access_token'), 'IGAA-old-token');
  assert.equal(url.searchParams.has('fb_exchange_token'), false);
  assert.equal(url.searchParams.has('client_secret'), false);
});

Deno.test('token renewal returns the new token and its lifetime', async () => {
  const { result } = await refreshWith({ access_token: 'IGAA-new', token_type: 'bearer', expires_in: 5183944 });
  assert.deepEqual(result, { accessToken: 'IGAA-new', expiresIn: 5183944 });
});

Deno.test('token renewal throws Instagram\'s error message', async () => {
  const { error } = await refreshWith({ error: { message: 'Session has expired', code: 190 } });
  assert.equal(error?.message, 'Session has expired');
});

Deno.test('token renewal throws when Instagram sends no token', async () => {
  const { error } = await refreshWith({});
  assert.equal(error?.message, 'Instagram returned no new token');
});
