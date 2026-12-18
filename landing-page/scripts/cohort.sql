-- Aggregate only. Bind @source to a single non-personal campaign source.
-- Pass @since and @until as UTC text in YYYY-MM-DD HH:MM:SS format.
-- Count first visits and signups in [since, until). Optional answers have no
-- timestamp, so snapshot this result at close if answer timing matters.
WITH per_visitor AS (
  SELECT v.id, v.arm,
         MAX(CASE WHEN i.email IS NOT NULL THEN 1 ELSE 0 END) AS joined,
         MAX(CASE WHEN i.switching_from <> 'Just curious' THEN 1 ELSE 0 END) AS named_tool,
         MAX(CASE WHEN i.switching_from = 'Just curious' THEN 1 ELSE 0 END) AS curious
  FROM interest_visitors AS v
  LEFT JOIN interest AS i
    ON i.visitor=v.id AND i.arm=v.arm AND i.joined_at>=@since AND i.joined_at<@until
  WHERE v.arm IN ('general','social') AND v.source=@source
    AND v.first_seen>=@since AND v.first_seen<@until
  GROUP BY v.id, v.arm
)
SELECT arm, COUNT(*) AS visitors, SUM(joined) AS signed_up, SUM(named_tool) AS named_tool,
       SUM(CASE WHEN named_tool=0 THEN curious ELSE 0 END) AS curious_only,
       SUM(CASE WHEN named_tool=0 AND curious=0 THEN joined ELSE 0 END) AS unanswered,
       ROUND(100.0 * AVG(joined), 2) AS signup_pct,
       ROUND(100.0 * AVG(named_tool), 2) AS named_tool_pct
FROM per_visitor
GROUP BY arm ORDER BY arm;
