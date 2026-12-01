import { useState, useEffect, useCallback } from 'react';
import { supabase, TABLES, PLATFORMS } from '../config/supabase';
import { getCdnUrl } from '../config/bunny';
import { useAuth } from './useAuth';
import { ScheduledPost, PostInput, PostStatus, CalendarEvent, PostMedia, ReelCover } from '../types';

interface UsePostsOptions {
  status?: PostStatus | PostStatus[];
  accountId?: string;
  startDate?: Date;
  endDate?: Date;
}

interface UsePostsReturn {
  posts: ScheduledPost[];
  calendarEvents: CalendarEvent[];
  loading: boolean;
  error: string | null;
  createPost: (input: PostInput) => Promise<string>;
  updatePost: (postId: string, updates: Partial<ScheduledPost>) => Promise<void>;
  deletePost: (postId: string) => Promise<void>;
  togglePinPost: (postId: string, accountId: string) => Promise<void>;
  getPostById: (postId: string) => ScheduledPost | undefined;
  refreshPosts: () => void;
}

// Database row type for scheduled posts
interface PostRow {
  id: string;
  user_id: string;
  platform: string;
  account_id: string;
  platform_user_id: string;
  post_type: string;
  caption: string | null;
  media: PostMedia[] | null;
  scheduled_time: string;
  status: string;
  publish_method: string;
  platform_post_id: string | null;
  permalink: string | null;
  published_at: string | null;
  first_comment: string | null;
  reel_cover: { type: 'frame' | 'custom'; storagePath: string; timestamp?: number } | null;
  error_message: string | null;
  is_pinned: boolean;
  is_ai_generated?: boolean;
  pin_board_id?: string | null;
  pin_link?: string | null;
  pin_alt_text?: string | null;
  created_at: string;
  updated_at: string;
}

// Generate CDN URLs for media items that have storagePath
function attachMediaUrls(posts: ScheduledPost[]): ScheduledPost[] {
  return posts.map(post => {
    if (!post.media || post.media.length === 0) return post;

    const updatedMedia = post.media.map(media => {
      const updates: Partial<PostMedia> = {};

      // Generate CDN URL from storage path (Bunny URLs are public)
      if (media.storagePath) {
        try {
          updates.url = getCdnUrl(media.storagePath);
        } catch {
          // Keep existing URL if CDN URL generation fails
        }
      }

      if (media.thumbnailStoragePath) {
        try {
          updates.thumbnailUrl = getCdnUrl(media.thumbnailStoragePath);
        } catch {
          // Keep existing URL if CDN URL generation fails
        }
      }

      return Object.keys(updates).length > 0 ? { ...media, ...updates } : media;
    });

    return { ...post, media: updatedMedia };
  });
}

// Generate CDN URLs for reel covers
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

// Convert database row to ScheduledPost type
const dbRowToPost = (row: PostRow): ScheduledPost => ({
  id: row.id,
  userId: row.user_id,
  platform: row.platform as ScheduledPost['platform'],
  accountId: row.account_id,
  platformUserId: row.platform_user_id,
  postType: row.post_type as ScheduledPost['postType'],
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
  isPinned: row.is_pinned ?? false,
  isAiGenerated: row.is_ai_generated === true,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  // Pinterest-specific fields (the details modal needs the board to allow Schedule)
  pinBoardId: row.pin_board_id || undefined,
  pinLink: row.pin_link || undefined,
  pinAltText: row.pin_alt_text || undefined,
});

export const usePosts = (options: UsePostsOptions = {}): UsePostsReturn => {
  const { user } = useAuth();
  const [posts, setPosts] = useState<ScheduledPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  // Extract date timestamps for stable dependency comparison
  const startDateTimestamp = options.startDate?.getTime();
  const endDateTimestamp = options.endDate?.getTime();

  // Force refresh posts
  const refreshPosts = useCallback(() => {
    setRefreshTrigger((prev) => prev + 1);
  }, []);

  // Convert posts to calendar events
  const calendarEvents: CalendarEvent[] = posts.map((post) => {
    const scheduledTime = post.scheduledTime instanceof Date
      ? post.scheduledTime
      : new Date(post.scheduledTime);
    return {
      id: post.id,
      title: post.caption?.slice(0, 50) || `${post.postType} post`,
      start: scheduledTime,
      end: new Date(scheduledTime.getTime() + 60 * 60 * 1000),
      resource: post,
    };
  });

  // Fetch posts
  useEffect(() => {
    if (!user?.id) {
      setPosts([]);
      setLoading(false);
      return;
    }

    const fetchPosts = async () => {
      setLoading(true);
      try {
        let query = supabase
          .from(TABLES.SCHEDULED_POSTS)
          .select('*')
          .eq('user_id', user.id);

        // Filter by status
        if (options.status) {
          if (Array.isArray(options.status)) {
            query = query.in('status', options.status);
          } else {
            query = query.eq('status', options.status);
          }
        }

        // Filter by account
        if (options.accountId) {
          query = query.eq('account_id', options.accountId);
        }

        // Filter by date range
        if (options.startDate) {
          query = query.gte('scheduled_time', options.startDate.toISOString());
        }
        if (options.endDate) {
          query = query.lte('scheduled_time', options.endDate.toISOString());
        }

        // Order by scheduled time
        query = query.order('scheduled_time', { ascending: true });

        const { data, error: fetchError } = await query;

        if (fetchError) {
          throw fetchError;
        }

        const posts = (data || []).map(dbRowToPost);
        // Generate CDN URLs for media and reel covers (synchronous - no API calls needed)
        const postsWithMediaUrls = attachMediaUrls(posts);
        const postsWithAllUrls = attachReelCoverUrls(postsWithMediaUrls);
        setPosts(postsWithAllUrls);
        setError(null);
      } catch (err) {
        console.error('Error fetching posts:', err);
        setError('Failed to load posts');
      } finally {
        setLoading(false);
      }
    };

    fetchPosts();

    // Set up real-time subscription
    const channel = supabase
      .channel('posts-changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: TABLES.SCHEDULED_POSTS,
          filter: `user_id=eq.${user.id}`,
        },
        () => {
          // Refresh on any change
          fetchPosts();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Using timestamps for stable date comparison
  }, [
    user?.id,
    options.status,
    options.accountId,
    startDateTimestamp,
    endDateTimestamp,
    refreshTrigger,
  ]);

  // Create a new post
  const createPost = async (input: PostInput): Promise<string> => {
    if (!user?.id) {
      throw new Error('User must be authenticated');
    }

    setError(null);

    try {
      // Get platform user ID from the account based on platform
      let platformUserId = '';

      if (input.platform === PLATFORMS.INSTAGRAM) {
        const { data: account } = await supabase
          .from(TABLES.IG_ACCOUNTS)
          .select('ig_user_id')
          .eq('id', input.accountId)
          .eq('user_id', user.id)
          .single();
        platformUserId = account?.ig_user_id || '';
      }
      // Future: Add fb_accounts and pin_accounts lookups

      const now = new Date().toISOString();
      const postData = {
        user_id: user.id,
        platform: input.platform,
        account_id: input.accountId,
        platform_user_id: platformUserId,
        post_type: input.postType,
        caption: input.caption || null,
        media: input.media,
        scheduled_time: input.scheduledTime.toISOString(),
        status: 'scheduled',
        publish_method: input.publishMethod,
        first_comment: input.firstComment || null,
        // Only ever sent as true (see posts.service.ts).
        ...(input.isAiGenerated === true ? { is_ai_generated: true } : {}),
        created_at: now,
        updated_at: now,
      };

      const { data, error: insertError } = await supabase
        .from(TABLES.SCHEDULED_POSTS)
        .insert(postData)
        .select('id')
        .single();

      if (insertError) {
        throw insertError;
      }

      return data.id;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to create post';
      setError(message);
      throw err;
    }
  };

  // Update an existing post
  const updatePost = async (
    postId: string,
    updates: Partial<ScheduledPost>
  ): Promise<void> => {
    if (!user?.id) {
      throw new Error('User must be authenticated');
    }

    setError(null);

    try {
      const updateData: Partial<PostRow> & { updated_at: string } = {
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
      if (updates.isPinned !== undefined) (updateData as Record<string, unknown>).is_pinned = updates.isPinned;
      // Never false: an AI-made post stays marked (migration 009's trigger says the same).
      if (updates.isAiGenerated === true) updateData.is_ai_generated = true;

      // See posts.service.ts: rescheduling an already-published (or in-flight)
      // post leaves it advertising a date the publisher cron will never act on,
      // because the cron only selects rows with status 'scheduled'.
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
        .eq('user_id', user.id);

      if (isRescheduling) {
        query = query.neq('status', 'published').neq('status', 'publishing');
      }

      const { data, error: updateError } = await query.select('id');

      if (updateError) {
        throw updateError;
      }

      if (isRescheduling && (!data || data.length === 0)) {
        throw new Error(
          'Cannot reschedule a post that has already been published or is currently publishing.'
        );
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to update post';
      setError(message);
      throw err;
    }
  };

  // Delete a post
  const deletePost = async (postId: string): Promise<void> => {
    if (!user?.id) {
      throw new Error('User must be authenticated');
    }

    setError(null);

    try {
      const { error: deleteError } = await supabase
        .from(TABLES.SCHEDULED_POSTS)
        .delete()
        .eq('id', postId)
        .eq('user_id', user.id);

      if (deleteError) {
        throw deleteError;
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to delete post';
      setError(message);
      throw err;
    }
  };

  // Toggle pin status on a post (max 3 per account)
  const togglePinPost = async (postId: string, accountId: string): Promise<void> => {
    if (!user?.id) {
      throw new Error('User must be authenticated');
    }

    const post = posts.find(p => p.id === postId);
    if (!post) throw new Error('Post not found');

    const currentlyPinned = post.isPinned ?? false;

    if (!currentlyPinned) {
      // Check pin count for this account
      const { count, error: countError } = await supabase
        .from(TABLES.SCHEDULED_POSTS)
        .select('id', { count: 'exact', head: true })
        .eq('account_id', accountId)
        .eq('is_pinned', true);

      if (countError) throw countError;
      if ((count ?? 0) >= 3) {
        throw new Error('Maximum 3 pinned posts per account');
      }
    }

    await updatePost(postId, { isPinned: !currentlyPinned });
  };

  // Get a specific post by ID
  const getPostById = useCallback(
    (postId: string): ScheduledPost | undefined => {
      return posts.find((post) => post.id === postId);
    },
    [posts]
  );

  return {
    posts,
    calendarEvents,
    loading,
    error,
    createPost,
    updatePost,
    deletePost,
    togglePinPost,
    getPostById,
    refreshPosts,
  };
};

export default usePosts;
