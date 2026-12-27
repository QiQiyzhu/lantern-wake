-- Input: pairs (level, policy, seed, a_win, b_win, a_reason, b_reason, a_turns, b_turns, a_blob, b_blob).
-- One assignment per unique triplet. Control checks above the terminal flags compare the entire packed record.
CREATE UNIQUE INDEX block_key ON pairs(level,policy,seed);
CREATE VIEW outcomes AS
SELECT *,
       CASE WHEN b_win > a_win THEN 'gain'
            WHEN b_win < a_win THEN 'loss'
            WHEN b_win = 1 THEN 'both'
            ELSE 'neither' END AS transition,
       b_win - a_win AS lift
FROM pairs;
CREATE VIEW block_effects AS
SELECT seed, count(*) AS pairs, avg(lift) AS delta,
       count(DISTINCT level) AS charts, count(DISTINCT policy) AS scripts
FROM outcomes GROUP BY seed;
CREATE VIEW guardrails AS
SELECT level, count(*) AS total,
       sum(a_win) AS wins_a, sum(b_win) AS wins_b,
       sum(transition='gain') AS gained, sum(transition='loss') AS lost,
       sum(a_reason=0) AS timeout_a, sum(b_reason=0) AS timeout_b,
       sum(a_reason=-1) AS sunk_a, sum(b_reason=-1) AS sunk_b,
       avg(a_turns) AS mean_a, avg(b_turns) AS mean_b,
       avg(lift)*100 AS delta_pp
FROM outcomes GROUP BY level;
CREATE VIEW outside_controls AS
SELECT level, policy, seed FROM outcomes
WHERE level IN (1,2,3,4,7,8) AND a_blob!=b_blob;
CREATE VIEW regression_share AS
WITH counts AS (
   SELECT level,policy,count(*) AS cases
   FROM outcomes WHERE transition='loss' GROUP BY level,policy
)
SELECT level, policy, cases, 100.0*cases/sum(cases) OVER () AS share_pct
FROM counts ORDER BY cases DESC,level,policy;
