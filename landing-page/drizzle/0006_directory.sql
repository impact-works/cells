-- Leave the former budget story's impressions and clicks intact.
ALTER TABLE interest_visitors ADD COLUMN story_directory INTEGER NOT NULL DEFAULT 0;
ALTER TABLE interest_visitors ADD COLUMN cta_directory INTEGER NOT NULL DEFAULT 0;
