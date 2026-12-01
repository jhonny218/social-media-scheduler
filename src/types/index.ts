// Supported platforms
export type Platform = 'instagram' | 'facebook' | 'pinterest';

// User types
export interface UserPreferences {
  timezone: string;
  notifications: {
    email: boolean;
    push: boolean;
  };
}

export interface User {
  id: string;
  uid?: string;
  email: string;
  displayName: string;
  photoURL?: string;
  planTier: 'free';
  createdAt: string;
  updatedAt: string;
  preferences: UserPreferences;
}

export interface UserInput {
  email: string;
  displayName: string;
  photoURL?: string;
}

// Instagram Account types (ig_ prefix in database)
export type InstagramAccountType = 'business' | 'creator' | 'personal';

export interface InstagramAccount {
  id: string;
  userId: string;
  igUserId: string; // was: instagramUserId
  instagramUserId?: string;
  username: string;
  accountType: InstagramAccountType;
  accessToken: string;
  tokenExpiresAt: string;
  profilePictureUrl?: string;
  followersCount: number;
  isConnected: boolean;
  createdAt: string;
  updatedAt: string;
}

// Facebook Page types (fb_ prefix in database)
export interface FacebookPage {
  id: string;
  userId: string;
  pageId: string;
  pageName: string;
  pageCategory?: string;
  pageAccessToken: string;
  tokenExpiresAt?: string;
  profilePictureUrl?: string;
  followersCount: number;
  fanCount: number;
  website?: string;
  isConnected: boolean;
  createdAt: string;
  updatedAt: string;
}

export type FacebookPostType = 'photo' | 'video' | 'link' | 'album' | 'reel';

// Pinterest Account types (pin_ prefix in database)
export type PinterestAccountType = 'PERSONAL' | 'BUSINESS';

export interface PinterestAccount {
  id: string;
  userId: string;
  pinUserId: string;
  username: string;
  accessToken: string;
  refreshToken: string;
  tokenExpiresAt: string;
  profilePictureUrl?: string;
  followersCount: number;
  accountType: PinterestAccountType;
  isConnected: boolean;
  createdAt: string;
  updatedAt: string;
}

// Pinterest Board types
export type PinterestBoardPrivacy = 'PUBLIC' | 'PROTECTED' | 'SECRET';

export interface PinterestBoard {
  id: string;
  accountId: string;
  boardId: string;
  boardName: string;
  description?: string;
  pinCount: number;
  followerCount: number;
  privacy: PinterestBoardPrivacy;
  createdAt: string;
  updatedAt: string;
}

export type PinterestPostType = 'pin' | 'video_pin';

// Post types
export type PostType = 'feed' | 'story' | 'reel' | 'carousel' | 'pin' | 'video';
export type PostStatus = 'draft' | 'scheduled' | 'publishing' | 'published' | 'failed';
export type PublishMethod = 'auto' | 'notification';

export interface PostMedia {
  id: string;
  url: string; // Signed URL (populated when fetching, may expire)
  storagePath?: string; // Storage path for regenerating signed URLs
  type: 'image' | 'video';
  order: number;
  thumbnailUrl?: string;
  thumbnailStoragePath?: string; // Storage path for video thumbnails
}

// Reel cover type (stored in database)
export interface ReelCover {
  type: 'frame' | 'custom';
  storagePath: string; // Storage path for generating signed URLs
  url?: string; // Signed URL (populated when fetching, not stored)
  timestamp?: number; // Video timestamp if type is 'frame'
}

// Local reel cover (before upload) - used in UI
export interface ReelCoverLocal {
  type: 'frame' | 'custom';
  data: string; // Base64 data URL for preview
  timestamp?: number;
}

export interface ScheduledPost {
  id: string;
  userId: string;
  platform: Platform;
  accountId: string;
  platformUserId: string; // was: instagramUserId
  postType: PostType;
  fbPostType?: FacebookPostType; // Facebook-specific post type
  caption?: string;
  media: PostMedia[];
  scheduledTime: string | Date;
  status: PostStatus;
  publishMethod: PublishMethod;
  platformPostId?: string; // was: instagramPostId
  instagramPostId?: string;
  permalink?: string;
  publishedAt?: string;
  firstComment?: string;
  reelCover?: ReelCover;
  errorMessage?: string;
  isPinned?: boolean;
  // Media made with AI: Instagram shows its "AI info" label. Once true, it stays true.
  isAiGenerated?: boolean;
  createdAt: string;
  updatedAt: string;
  // Pinterest-specific fields
  pinBoardId?: string;
  pinLink?: string;
  pinAltText?: string;
}

export interface PostInput {
  platform: Platform;
  accountId: string;
  postType: PostType;
  fbPostType?: FacebookPostType; // Facebook-specific post type
  caption?: string;
  media: PostMedia[];
  scheduledTime: Date;
  publishMethod: PublishMethod;
  firstComment?: string;
  reelCover?: ReelCover;
  isAiGenerated?: boolean;
  // Pinterest-specific fields
  pinBoardId?: string;
  pinLink?: string;
  pinAltText?: string;
}

// Media Library types
export type MediaType = 'image' | 'video';

export interface MediaItem {
  id: string;
  userId: string;
  fileName: string;
  fileType: MediaType;
  mimeType: string;
  fileSize: number;
  storagePath: string;
  downloadUrl: string;
  thumbnailUrl?: string;
  width?: number;
  height?: number;
  uploadedAt: string;
}

// Calendar Event type for react-big-calendar
export interface CalendarEvent {
  id: string;
  title: string;
  start: Date;
  end: Date;
  resource: ScheduledPost;
}

// Analytics types
export interface PostInsights {
  postId: string;
  impressions: number;
  reach: number;
  engagement: number;
  likes: number;
  comments: number;
  saves: number;
  shares: number;
}

export interface AccountInsights {
  accountId: string;
  followersCount: number;
  followersGrowth: number;
  profileViews: number;
  websiteClicks: number;
  postsCount: number;
  period: string;
}

// AI Caption types
export interface CaptionGenerationRequest {
  imageUrl?: string;
  imageUrls?: string[]; // Multiple images/frames for video content
  isVideo?: boolean; // Flag to indicate this is video content
  tone: 'casual' | 'professional' | 'playful' | 'inspirational';
  includeHashtags: boolean;
  maxLength?: number;
}

export interface CaptionGenerationResponse {
  caption: string;
  hashtags?: string[];
}

export interface HashtagSuggestionRequest {
  caption: string;
  niche?: string;
}

export interface HashtagSuggestionResponse {
  hashtags: string[];
}

// Auth types
export interface AuthState {
  user: User | null;
  loading: boolean;
  error: string | null;
}

// Form types
export interface LoginFormData {
  email: string;
  password: string;
}

export interface SignupFormData {
  email: string;
  password: string;
  confirmPassword: string;
  displayName: string;
}

// API Response types
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

// Instagram OAuth types
export interface InstagramOAuthResponse {
  access_token: string;
  user_id: string;
}

export interface InstagramUserProfile {
  id: string;
  username: string;
  account_type: string;
  media_count: number;
  profile_picture_url?: string;
  followers_count?: number;
}
