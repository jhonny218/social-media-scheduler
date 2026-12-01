import { supabase, TABLES } from '../config/supabase';
import { getCdnUrl } from '../config/bunny';
import { ScheduledPost, PostInput, PostStatus, PostMedia, ReelCover } from '../types';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const dbRowToPost = (row: any): ScheduledPost => ({
  id: row.id,
  userId: row.user_id,
  platform: row.platform,
  accountId: row.account_id,
  platformUserId: row.platform_user_id,
  postType: row.post_type as ScheduledPost['postType'],
  fbPostType: row.fb_post_type || undefined,
  caption: row.caption || undefined,
  media: (row.media as PostMedia[]) || [],
  reelCover: row.reel_cover || undefined,
  scheduledTime: row.scheduled_time,
  status: row.status as PostStatus,
  publishMethod: row.publish_method as ScheduledPost['publishMethod'],
  platformPostId: row.platform_post_id || undefined,
  permalink: row.permalink || undefined,
  publishedAt: row.published_at || undefined,
  firstComment: row.first_comment || undefined,
  errorMessage: row.error_message || undefined,
  isAiGenerated: row.is_ai_generated === true,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  // Pinterest-specific fields
  pinBoardId: row.pin_board_id || undefined,
  pinLink: row.pin_link || undefined,
  pinAltText: row.pin_alt_text || undefined,
});

// Generate CDN URLs for reel covers (synchronous - Bunny URLs are public)
function attachReelCoverUrls(posts: ScheduledPost[]): ScheduledPost[] {
  return posts.map(post => {
    if (post.reelCover?.storagePath) {
      try {
        const url = getCdnUrl(post.reelCover.storagePath);
        return {
          ...post,
          reelCover: { ...post.reelCover, url } as ReelCover,
        };
      } catch {
        // Keep existing reelCover if CDN URL generation fails
      }
    }
    return post;
  });
}

// Generate CDN URLs for media items
function attachMediaUrls(posts: ScheduledPost[]): ScheduledPost[] {
  return posts.map(post => {
    if (!post.media || post.media.length === 0) return post;

    const updatedMedia = post.media.map(media => {
      const updates: Partial<PostMedia> = {};

      if (media.storagePath) {
        try {
          updates.url = getCdnUrl(media.storagePath);
        } catch {
          // Keep existing URL
        }
      }

      if (media.thumbnailStoragePath) {
        try {
          updates.thumbnailUrl = getCdnUrl(media.thumbnailStoragePath);
        } catch {
          // Keep existing URL
        }
      }

      return Object.keys(updates).length > 0 ? { ...media, ...updates } : media;
    });

    return { ...post, media: updatedMedia };
  });
}

// Attach all CDN URLs to posts
function attachAllUrls(posts: ScheduledPost[]): ScheduledPost[] {
  const withMediaUrls = attachMediaUrls(posts);
  return attachReelCoverUrls(withMediaUrls);
}

export class PostsService {
  private userId: string;

  constructor(userId: string) {
    this.userId = userId;
  }

  // Get all posts for the user
  async getAllPosts(): Promise<ScheduledPost[]> {
    const { data, error } = await supabase
      .from(TABLES.SCHEDULED_POSTS)
      .select('*')
      .eq('user_id', this.userId)
      .order('scheduled_time', { ascending: true });

    if (error) {
      throw new Error(`Failed to fetch posts: ${error.message}`);
    }

    const posts = (data || []).map(dbRowToPost);
    return attachAllUrls(posts);
  }

  // Get posts with pagination
  async getPostsPaginated(
    pageSize: number = 20,
    offset: number = 0
  ): Promise<{ posts: ScheduledPost[]; hasMore: boolean }> {
    const { data, error, count } = await supabase
      .from(TABLES.SCHEDULED_POSTS)
      .select('*', { count: 'exact' })
      .eq('user_id', this.userId)
      .order('scheduled_time', { ascending: true })
      .range(offset, offset + pageSize - 1);

    if (error) {
      throw new Error(`Failed to fetch posts: ${error.message}`);
    }

    const posts = (data || []).map(dbRowToPost);
    const postsWithUrls = attachAllUrls(posts);
    const hasMore = count ? offset + pageSize < count : false;

    return { posts: postsWithUrls, hasMore };
  }

  // Get posts by status
  async getPostsByStatus(status: PostStatus | PostStatus[]): Promise<ScheduledPost[]> {
    let query = supabase
      .from(TABLES.SCHEDULED_POSTS)
      .select('*')
      .eq('user_id', this.userId);

    if (Array.isArray(status)) {
      query = query.in('status', status);
    } else {
      query = query.eq('status', status);
    }

    const { data, error } = await query.order('scheduled_time', { ascending: true });

    if (error) {
      throw new Error(`Failed to fetch posts: ${error.message}`);
    }

    const posts = (data || []).map(dbRowToPost);
    return attachAllUrls(posts);
  }

  // Get posts for a date range
  async getPostsInRange(startDate: Date, endDate: Date): Promise<ScheduledPost[]> {
    const { data, error } = await supabase
      .from(TABLES.SCHEDULED_POSTS)
      .select('*')
      .eq('user_id', this.userId)
      .gte('scheduled_time', startDate.toISOString())
      .lte('scheduled_time', endDate.toISOString())
      .order('scheduled_time', { ascending: true });

    if (error) {
      throw new Error(`Failed to fetch posts: ${error.message}`);
    }

    const posts = (data || []).map(dbRowToPost);
    return attachAllUrls(posts);
  }

  // Get posts for a specific account
  async getPostsByAccount(accountId: string): Promise<ScheduledPost[]> {
    const { data, error } = await supabase
      .from(TABLES.SCHEDULED_POSTS)
      .select('*')
      .eq('user_id', this.userId)
      .eq('account_id', accountId)
      .order('scheduled_time', { ascending: true });

    if (error) {
      throw new Error(`Failed to fetch posts: ${error.message}`);
    }

    const posts = (data || []).map(dbRowToPost);
    return attachAllUrls(posts);
  }

  // Get a single post by ID
  async getPostById(postId: string): Promise<ScheduledPost | null> {
    const { data, error } = await supabase
      .from(TABLES.SCHEDULED_POSTS)
      .select('*')
      .eq('id', postId)
      .eq('user_id', this.userId)
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        return null; // Not found
      }
      throw new Error(`Failed to fetch post: ${error.message}`);
    }

    if (!data) return null;

    const post = dbRowToPost(data);
    const [postWithUrls] = attachAllUrls([post]);
    return postWithUrls;
  }

  // Create a new post
  async createPost(input: PostInput, platformUserId: string): Promise<string> {
    const now = new Date().toISOString();
    const postData = {
      user_id: this.userId,
      platform: input.platform,
      account_id: input.accountId,
      platform_user_id: platformUserId,
      post_type: input.postType,
      fb_post_type: input.fbPostType || null,
      caption: input.caption || null,
      media: input.media,
      scheduled_time: input.scheduledTime.toISOString(),
      status: 'scheduled',
      publish_method: input.publishMethod,
      first_comment: input.firstComment || null,
      reel_cover: input.reelCover || null,
      // Pinterest-specific fields
      pin_board_id: input.pinBoardId || null,
      pin_link: input.pinLink || null,
      pin_alt_text: input.pinAltText || null,
      // Only ever sent as true: the key stays out otherwise, so a database without
      // migration 009 still takes ordinary posts.
      ...(input.isAiGenerated === true ? { is_ai_generated: true } : {}),
      created_at: now,
      updated_at: now,
    };

    const { data, error } = await supabase
      .from(TABLES.SCHEDULED_POSTS)
      .insert(postData)
      .select('id')
      .single();

    if (error) {
      throw new Error(`Failed to create post: ${error.message}`);
    }

    return data.id;
  }

  // Hand a draft to the publisher by moving it to 'scheduled'. The publisher cron
  // only acts on 'scheduled' rows. Filtering on the old status server-side (not
  // reading it first) means a draft that changed in between is never overwritten.
  // Only a draft of this user whose time is still ahead, in the same request: a modal left open
  // since before the time passed can't hand the publisher a post that is already late.
  async scheduleDraft(postId: string): Promise<void> {
    const now = new Date().toISOString();
    const { data, error } = await supabase
      .from(TABLES.SCHEDULED_POSTS)
      .update({ status: 'scheduled', updated_at: now })
      .eq('id', postId)
      .eq('user_id', this.userId)
      .eq('status', 'draft')
      .gt('scheduled_time', now)
      .select('id');

    if (error) {
      throw new Error(`Failed to schedule post: ${error.message}`);
    }

    if (!data || data.length === 0) {
      // Nothing changed: say why, from the row as it is now.
      const { data: row } = await supabase
        .from(TABLES.SCHEDULED_POSTS)
        .select('status, scheduled_time')
        .eq('id', postId)
        .eq('user_id', this.userId)
        .maybeSingle();
      if (row && row.status === 'draft') {
        throw new Error('The time has passed. Change it first.');
      }
      throw new Error('This post is no longer a draft');
    }
  }

  // Update a post
  async updatePost(postId: string, updates: Partial<ScheduledPost>): Promise<void> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const updateData: Record<string, any> = {
      updated_at: new Date().toISOString(),
    };

    if (updates.caption !== undefined) updateData.caption = updates.caption;
    if (updates.media) updateData.media = updates.media;
    if (updates.scheduledTime) {
      updateData.scheduled_time = updates.scheduledTime instanceof Date
        ? updates.scheduledTime.toISOString()
        : updates.scheduledTime;
    }
    if (updates.status) updateData.status = updates.status;
    if (updates.firstComment !== undefined) updateData.first_comment = updates.firstComment;
    if (updates.postType) updateData.post_type = updates.postType;
    if (updates.fbPostType !== undefined) updateData.fb_post_type = updates.fbPostType;
    if (updates.reelCover !== undefined) updateData.reel_cover = updates.reelCover;
    if (updates.pinBoardId !== undefined) updateData.pin_board_id = updates.pinBoardId || null;
    if (updates.pinLink !== undefined) updateData.pin_link = updates.pinLink || null;
    if (updates.pinAltText !== undefined) updateData.pin_alt_text = updates.pinAltText || null;
    // Never false: an AI-made post stays marked (migration 009's trigger says the same).
    if (updates.isAiGenerated === true) updateData.is_ai_generated = true;

    // Moving scheduled_time on a post that has already gone out (or is mid-flight)
    // only rewrites history: the publisher cron exclusively picks up rows with
    // status 'scheduled', so the row keeps a future date it will never act on and
    // the UI reports a publish that never happened. Filter on the old status
    // server-side rather than reading it first, so a publish that lands between
    // the read and the write can't slip through.
    // Mirrors the DB trigger in migration 007: an update that also moves status
    // out of published/publishing is an explicit re-queue, and stays allowed.
    const isRequeue =
      updateData.status !== undefined &&
      updateData.status !== 'published' &&
      updateData.status !== 'publishing';
    const isRescheduling = updateData.scheduled_time !== undefined && !isRequeue;

    let query = supabase
      .from(TABLES.SCHEDULED_POSTS)
      .update(updateData)
      .eq('id', postId)
      .eq('user_id', this.userId);

    if (isRescheduling) {
      query = query.neq('status', 'published').neq('status', 'publishing');
    }

    const { data, error } = await query.select('id');

    if (error) {
      throw new Error(`Failed to update post: ${error.message}`);
    }

    if (isRescheduling && (!data || data.length === 0)) {
      throw new Error(
        'Cannot reschedule a post that has already been published or is currently publishing.'
      );
    }
  }

  // Update post status
  async updatePostStatus(
    postId: string,
    status: PostStatus,
    additionalData?: {
      platformPostId?: string;
      publishedAt?: string;
      errorMessage?: string;
    }
  ): Promise<void> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const updateData: Record<string, any> = {
      status,
      updated_at: new Date().toISOString(),
    };

    if (additionalData?.platformPostId) {
      updateData.platform_post_id = additionalData.platformPostId;
    }
    if (additionalData?.publishedAt) {
      updateData.published_at = additionalData.publishedAt;
    }
    if (additionalData?.errorMessage) {
      updateData.error_message = additionalData.errorMessage;
    }

    const { error } = await supabase
      .from(TABLES.SCHEDULED_POSTS)
      .update(updateData)
      .eq('id', postId)
      .eq('user_id', this.userId);

    if (error) {
      throw new Error(`Failed to update post status: ${error.message}`);
    }
  }

  // Delete a post
  async deletePost(postId: string): Promise<void> {
    const { error } = await supabase
      .from(TABLES.SCHEDULED_POSTS)
      .delete()
      .eq('id', postId)
      .eq('user_id', this.userId);

    if (error) {
      throw new Error(`Failed to delete post: ${error.message}`);
    }
  }

  // Get scheduled posts ready to publish
  async getPostsToPublish(): Promise<ScheduledPost[]> {
    const now = new Date().toISOString();

    const { data, error } = await supabase
      .from(TABLES.SCHEDULED_POSTS)
      .select('*')
      .eq('user_id', this.userId)
      .eq('status', 'scheduled')
      .lte('scheduled_time', now)
      .order('scheduled_time', { ascending: true });

    if (error) {
      throw new Error(`Failed to fetch posts to publish: ${error.message}`);
    }

    const posts = (data || []).map(dbRowToPost);
    return attachAllUrls(posts);
  }

  // Get post statistics
  async getPostStats(): Promise<{
    total: number;
    scheduled: number;
    published: number;
    failed: number;
    draft: number;
  }> {
    const posts = await this.getAllPosts();

    return {
      total: posts.length,
      scheduled: posts.filter((p) => p.status === 'scheduled').length,
      published: posts.filter((p) => p.status === 'published').length,
      failed: posts.filter((p) => p.status === 'failed').length,
      draft: posts.filter((p) => p.status === 'draft').length,
    };
  }
}

export default PostsService;
