-- Aggregate only. Bind @source to a single non-personal campaign source.
-- Pass @since and @until as UTC text in YYYY-MM-DD HH:MM:SS format.
-- Count first visits, signups and follow-up answers in [since, until).
-- has_system: the person says they built, update or took over something others rely on.
-- offered_call: they ticked the 30-minute call. Count calls held separately.
WITH per_visitor AS (
  SELECT v.id, v.arm,
         MAX(CASE WHEN i.email IS NOT NULL THEN 1 ELSE 0 END) AS joined,
         MAX(CASE WHEN a.role IN ('built','contributor','inherited') THEN 1 ELSE 0 END) AS has_system,
         MAX(CASE WHEN a.call_ok = 1 THEN 1 ELSE 0 END) AS offered_call,
         MAX(CASE WHEN a.role = 'curious' THEN 1 ELSE 0 END) AS curious,
         MAX(CASE WHEN a.request_id IS NOT NULL THEN 1 ELSE 0 END) AS answered
  FROM interest_visitors AS v
  LEFT JOIN interest AS i
    ON i.visitor=v.id AND i.arm=v.arm AND i.joined_at>=@since AND i.joined_at<@until
  LEFT JOIN interest AS a
    ON a.request_id=i.request_id AND a.details_at<@until
  WHERE v.arm IN ('delegate','social') AND v.source=@source
    AND v.first_seen>=@since AND v.first_seen<@until
  GROUP BY v.id, v.arm
)
SELECT arm, COUNT(*) AS visitors, SUM(joined) AS signed_up,
       SUM(has_system) AS has_system, SUM(offered_call) AS offered_call,
       SUM(CASE WHEN has_system=0 THEN curious ELSE 0 END) AS curious_only,
       SUM(CASE WHEN answered=0 THEN joined ELSE 0 END) AS no_answers,
       ROUND(100.0 * AVG(joined), 2) AS signup_pct,
       ROUND(100.0 * AVG(has_system), 2) AS has_system_pct,
       ROUND(100.0 * AVG(offered_call), 2) AS call_pct
FROM per_visitor
GROUP BY arm ORDER BY arm;
