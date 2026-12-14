// Pinterest API v5 utilities

import { apiError, fetchSafe, redactUrl, xmlErrorCode } from './redact.ts';

const PINTEREST_API_BASE = 'https://api.pinterest.com/v5';

export interface PinterestAccount {
  id: string;
  pin_user_id: string;
  access_token: string;
  refresh_token: string;
  token_expires_at: string;
}

export interface PublishResult {
  id: string;
  url?: string;
}

export interface PinterestPinMedia {
  media_type: 'image' | 'video' | 'multiple_images' | 'multiple_mixed';
  images?: {
    originals?: { url: string; width: number; height: number };
    '1200x'?: { url: string; width: number; height: number };
    '600x'?: { url: string; width: number; height: number };
  };
}

export interface PinterestPin {
  id: string;
  title?: string;
  description?: string;
  link?: string;
  media?: PinterestPinMedia;
  created_at: string;
  board_id?: string;
  alt_text?: string;
}

export interface PinterestPinsResponse {
  items: PinterestPin[];
  bookmark?: string;
}

export interface PinterestUserProfile {
  id: string;
  username: string;
  profile_image?: string;
  account_type?: string;
  follower_count?: number;
}

export interface PinterestBoard {
  id: string;
  name: string;
  description?: string;
  pin_count?: number;
  follower_count?: number;
  privacy: 'PUBLIC' | 'PROTECTED' | 'SECRET';
}

/**
 * Get user profile from Pinterest
 */
export async function getUserProfile(
  accessToken: string
): Promise<PinterestUserProfile> {
  const url = `${PINTEREST_API_BASE}/user_account`;
  console.log('Fetching Pinterest user profile...');

  const response = await fetchSafe(url, {
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
  });

  const responseText = await response.text();
  console.log('User profile response status:', response.status);

  let data;
  try {
    data = JSON.parse(responseText);
  } catch {
    throw new Error(`Invalid response from Pinterest (status ${response.status})`);
  }

  if (!response.ok || data.code) {
    throw new Error(data.message || 'Failed to get user profile');
  }

  return {
    id: data.id || data.username,
    username: data.username,
    profile_image: data.profile_image,
    account_type: data.account_type,
    follower_count: data.follower_count,
  };
}

/**
 * Get user's boards from Pinterest
 */
export async function getUserBoards(
  accessToken: string
): Promise<PinterestBoard[]> {
  const url = `${PINTEREST_API_BASE}/boards?page_size=100`;
  console.log('Fetching Pinterest boards...');

  const response = await fetchSafe(url, {
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
  });

  const responseText = await response.text();
  console.log('Boards response status:', response.status);

  let data;
  try {
    data = JSON.parse(responseText);
  } catch {
    throw new Error(`Invalid response from Pinterest (status ${response.status})`);
  }

  if (!response.ok || data.code) {
    throw new Error(data.message || 'Failed to get boards');
  }

  return (data.items || []).map((board: {
    id: string;
    name: string;
    description?: string;
    pin_count?: number;
    follower_count?: number;
    privacy: string;
  }) => ({
    id: board.id,
    name: board.name,
    description: board.description,
    pin_count: board.pin_count,
    follower_count: board.follower_count,
    privacy: board.privacy || 'PUBLIC',
  }));
}

/**
 * Get user's pins from Pinterest
 */
export async function getUserPins(
  accessToken: string,
  options?: { pageSize?: number; bookmark?: string }
): Promise<PinterestPinsResponse> {
  const pageSize = options?.pageSize || 50;
  let url = `${PINTEREST_API_BASE}/pins?page_size=${pageSize}`;
  if (options?.bookmark) {
    url += `&bookmark=${encodeURIComponent(options.bookmark)}`;
  }
  console.log('Fetching Pinterest pins...');

  const response = await fetchSafe(url, {
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
  });

  const responseText = await response.text();
  console.log('Pins response status:', response.status);

  let data;
  try {
    data = JSON.parse(responseText);
  } catch {
    throw new Error(`Invalid response from Pinterest (status ${response.status})`);
  }

  if (!response.ok || data.code) {
    throw new Error(data.message || 'Failed to get pins');
  }

  return {
    items: data.items || [],
    bookmark: data.bookmark || undefined,
  };
}

/**
 * Create a pin on Pinterest
 */
export async function createPin(
  accessToken: string,
  options: {
    boardId: string;
    mediaUrl: string;
    title?: string;
    description?: string;
    link?: string;
    altText?: string;
  }
): Promise<PublishResult> {
  const url = `${PINTEREST_API_BASE}/pins`;
  console.log('Creating pin at:', url);

  const body: Record<string, unknown> = {
    board_id: options.boardId,
    media_source: {
      source_type: 'image_url',
      url: options.mediaUrl,
    },
  };

  if (options.title) {
    body.title = options.title;
  }
  if (options.description) {
    body.description = options.description;
  }
  if (options.link) {
    body.link = options.link;
  }
  if (options.altText) {
    body.alt_text = options.altText;
  }

  const response = await fetchSafe(url, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  const responseText = await response.text();
  console.log('Create pin response status:', response.status);

  let data;
  try {
    data = JSON.parse(responseText);
  } catch {
    throw new Error(`Invalid response from Pinterest (status ${response.status})`);
  }

  if (!response.ok || data.code) {
    throw new Error(data.message || 'Failed to create pin');
  }

  if (!data.id) {
    throw new Error(`Pin ID not returned (status ${response.status})`);
  }

  return {
    id: data.id,
    url: data.link,
  };
}

/**
 * Create a video pin on Pinterest
 * Note: Video pins require a multi-step process
 */
export async function createVideoPin(
  accessToken: string,
  options: {
    boardId: string;
    videoUrl: string;
    coverImageUrl?: string;
    title?: string;
    description?: string;
    link?: string;
    altText?: string;
  }
): Promise<PublishResult> {
  const url = `${PINTEREST_API_BASE}/pins`;
  console.log('Creating video pin at:', url);

  const body: Record<string, unknown> = {
    board_id: options.boardId,
    media_source: {
      source_type: 'video_id',
      media_id: options.videoUrl,
      ...(options.coverImageUrl
        ? { cover_image_url: options.coverImageUrl }
        : { cover_image_key_frame_time: 1.0 }),
    },
  };

  if (options.title) {
    body.title = options.title;
  }
  if (options.description) {
    body.description = options.description;
  }
  if (options.link) {
    body.link = options.link;
  }
  if (options.altText) {
    body.alt_text = options.altText;
  }

  const response = await fetchSafe(url, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  const responseText = await response.text();
  console.log('Create video pin response status:', response.status);

  let data;
  try {
    data = JSON.parse(responseText);
  } catch {
    throw new Error(`Invalid response from Pinterest (status ${response.status})`);
  }

  if (!response.ok || data.code) {
    throw new Error(data.message || 'Failed to create video pin');
  }

  return {
    id: data.id,
    url: data.link,
  };
}

/**
 * Register a video with Pinterest and upload the file, without waiting for processing.
 * Returns the media_id that createVideoPin takes once getVideoStatus reports 'succeeded'.
 * The scheduled publisher saves this id on the post and checks it on later runs, so no
 * single run waits on Pinterest's processing (a run is cut off at about 150 seconds).
 */
export async function startVideoUpload(
  accessToken: string,
  options: {
    videoUrl: string;
  }
): Promise<{ mediaId: string }> {
  // Step 1: Register the media upload
  const registerUrl = `${PINTEREST_API_BASE}/media`;
  console.log('Registering video upload...');

  const registerResponse = await fetchSafe(registerUrl, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      media_type: 'video',
    }),
  });

  const registerText = await registerResponse.text();
  console.log('Register response status:', registerResponse.status);

  let registerData;
  try {
    registerData = JSON.parse(registerText);
  } catch {
    throw new Error(`Invalid register response (status ${registerResponse.status})`);
  }

  if (!registerResponse.ok || registerData.code) {
    throw new Error(registerData.message || 'Failed to register video upload');
  }

  const mediaId = registerData.media_id;
  const uploadUrl = registerData.upload_url;
  const uploadParameters = registerData.upload_parameters;

  if (!mediaId || !uploadUrl) {
    throw new Error('Missing media_id or upload_url from register response');
  }

  // Step 2: Upload the video file to the provided URL using multipart/form-data
  // Pinterest returns upload_parameters that must be included as form fields
  console.log('Fetching video from:', redactUrl(options.videoUrl));
  const videoResponse = await fetchSafe(options.videoUrl);
  if (!videoResponse.ok) {
    throw new Error('Failed to fetch video from URL');
  }

  const videoBlob = await videoResponse.blob();
  console.log('Uploading video to Pinterest...');

  const formData = new FormData();

  // Add all upload parameters from Pinterest as form fields (must come before the file)
  if (uploadParameters) {
    for (const [key, value] of Object.entries(uploadParameters)) {
      formData.append(key, value as string);
    }
  }

  // Add the video file last (S3 requires the file field to be last)
  formData.append('file', videoBlob, 'video.mp4');

  const uploadResponse = await fetchSafe(uploadUrl, {
    method: 'POST',
    body: formData,
    // Do NOT set Content-Type header — fetch will auto-set it with the correct boundary
  });

  if (!uploadResponse.ok) {
    // S3-style XML errors can echo the signed upload policy: keep only the error code.
    const uploadError = await uploadResponse.text();
    throw new Error(`Failed to upload video (status ${uploadResponse.status}, ${xmlErrorCode(uploadError)})`);
  }

  return { mediaId };
}

/**
 * One check of a registered video: 'registered', 'processing', 'succeeded' or 'failed'.
 * An unreadable answer counts as still processing, so the next check decides.
 */
export async function getVideoStatus(accessToken: string, mediaId: string): Promise<string> {
  const statusResponse = await fetchSafe(`${PINTEREST_API_BASE}/media/${mediaId}`, {
    headers: {
      'Authorization': `Bearer ${accessToken}`,
    },
  });

  const statusText = await statusResponse.text();
  try {
    const statusData = JSON.parse(statusText);
    console.log(`Video status: HTTP ${statusResponse.status}, status ${statusData.status}`);
    return typeof statusData.status === 'string' ? statusData.status : 'processing';
  } catch {
    console.log(`Video status: HTTP ${statusResponse.status}, unreadable body`);
    return 'processing';
  }
}

/**
 * Upload video to Pinterest and wait for processing (up to 5 minutes), in one call.
 * Used by publish-pinterest-post. The scheduled publisher uses startVideoUpload and
 * getVideoStatus across runs instead.
 */
export async function uploadVideo(
  accessToken: string,
  options: {
    videoUrl: string;
  }
): Promise<{ mediaId: string }> {
  const { mediaId } = await startVideoUpload(accessToken, options);

  let status = 'processing';
  let attempts = 0;
  const maxAttempts = 60; // 5 minutes max wait

  while ((status === 'processing' || status === 'registered') && attempts < maxAttempts) {
    await new Promise(resolve => setTimeout(resolve, 5000)); // Wait 5 seconds
    attempts++;
    status = await getVideoStatus(accessToken, mediaId);

    if (status === 'failed') {
      throw new Error('Video processing failed');
    }
  }

  if (status !== 'succeeded') {
    throw new Error('Video processing timed out');
  }

  return { mediaId };
}

/**
 * Refresh access token using refresh token
 */
export async function refreshAccessToken(
  refreshToken: string,
  appId: string,
  appSecret: string
): Promise<{ accessToken: string; refreshToken: string; expiresIn: number }> {
  const url = 'https://api.pinterest.com/v5/oauth/token';
  console.log('Refreshing Pinterest access token...');

  const credentials = btoa(`${appId}:${appSecret}`);

  const response = await fetchSafe(url, {
    method: 'POST',
    headers: {
      'Authorization': `Basic ${credentials}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
    }),
  });

  // The body holds the new access and refresh tokens: log and throw only the status and error fields.
  const responseText = await response.text();
  console.log('Token refresh response status:', response.status);

  let data;
  try {
    data = JSON.parse(responseText);
  } catch {
    throw new Error(`Invalid token response (status ${response.status})`);
  }

  if (!response.ok || data.error) {
    console.error('Token refresh error:', apiError(data));
    throw new Error(data.error_description || data.error || 'Failed to refresh token');
  }

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresIn: data.expires_in,
  };
}

/**
 * Validate access token
 */
export async function validateToken(
  accessToken: string
): Promise<{ valid: boolean; expiresAt?: Date }> {
  try {
    await getUserProfile(accessToken);
    return { valid: true };
  } catch {
    return { valid: false };
  }
}
