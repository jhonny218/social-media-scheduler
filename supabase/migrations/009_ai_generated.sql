-- Migration: Add is_ai_generated column to sch_scheduled_posts
-- Marks a post whose media was made with AI. Prana Studio sets it on the
-- Instagram row of an AI-video Reel; both publishers then send
-- is_ai_generated=true to Instagram so the post carries its "AI info" label.

ALTER TABLE sch_scheduled_posts
ADD COLUMN is_ai_generated boolean NOT NULL DEFAULT false;

-- Comment for documentation
COMMENT ON COLUMN sch_scheduled_posts.is_ai_generated IS 'True when the post''s media was made with AI. Sent to Instagram as is_ai_generated=true on Reels and single image/video posts, so Instagram shows its "AI info" label. Once true it stays true (trigger keep_is_ai_generated_sch_scheduled_posts).';

-- Once a post is marked as AI-made, no edit may unmark it: an edit that drops the
-- key or sends false (an old client, a form that rebuilt the post) must not let the
-- post publish without its label. The browser writes this table directly under
-- RLS, so the rule lives in the database.
CREATE OR REPLACE FUNCTION keep_is_ai_generated()
RETURNS TRIGGER AS $$
BEGIN
  NEW.is_ai_generated := OLD.is_ai_generated OR NEW.is_ai_generated;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'keep_is_ai_generated_sch_scheduled_posts'
  ) THEN
    EXECUTE 'CREATE TRIGGER keep_is_ai_generated_sch_scheduled_posts BEFORE UPDATE ON sch_scheduled_posts FOR EACH ROW EXECUTE FUNCTION keep_is_ai_generated()';
  END IF;
END;
$$ LANGUAGE plpgsql;
