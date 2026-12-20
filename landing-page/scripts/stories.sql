-- Aggregate only. Which story moves people to the form?
-- Bind @source, @since and @until as in cohort.sql. Earlier stories are seen by
-- more people, so compare clicks and signups per exposed visitor, not raw totals.
-- For the v4 page only. Use a fresh campaign source.
-- A signup counts towards the last call to action clicked before it.
WITH visitors AS (
  SELECT * FROM interest_visitors
  WHERE arm IN ('delegate','social') AND source=@source AND first_seen>=@since AND first_seen<@until
), signups AS (
  SELECT DISTINCT i.visitor, i.cta_from FROM interest AS i
  JOIN visitors AS v ON v.id=i.visitor AND v.arm=i.arm
  WHERE i.joined_at>=@since AND i.joined_at<@until
), per_story AS (
  SELECT 1 AS position, 'ski' AS story, story_ski AS seen, cta_ski AS clicked, id FROM visitors
  UNION ALL SELECT 2, 'directory', story_directory, cta_directory, id FROM visitors
  UNION ALL SELECT 3, 'apps', story_apps, cta_apps, id FROM visitors
  UNION ALL SELECT 4, 'research', story_research, cta_research, id FROM visitors
)
SELECT story, SUM(seen) AS seen, SUM(clicked) AS clicked,
       (SELECT COUNT(DISTINCT visitor) FROM signups WHERE cta_from=story) AS signed_up,
       ROUND(100.0 * SUM(seen * clicked) / NULLIF(SUM(seen), 0), 2) AS click_pct_of_seen
FROM per_story
GROUP BY position, story ORDER BY position;
