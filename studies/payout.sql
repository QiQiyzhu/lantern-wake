-- Two payout rules use the same script, map and moves. Only won chests pay.
-- Default accounts group k adjacent seeds. For the sensitivity check, interleave seeds.
WITH numbered AS (
 SELECT level,bot,seed,
        CASE WHEN :alt THEN (seed-:start)%(:n/:k) ELSE (seed-:start)/:k END AS book,
        raw,raw+(CASE WHEN won=1 THEN chest*(:price-5) ELSE 0 END) AS altpay
 FROM attempt
), best AS (
 SELECT *,ROW_NUMBER() OVER (PARTITION BY bot,book ORDER BY level,seed) AS t,
        MAX(raw) OVER w AS a,MAX(altpay) OVER w AS b
 FROM numbered WINDOW w AS (PARTITION BY bot,book,level ORDER BY seed ROWS UNBOUNDED PRECEDING)
), gains AS (
 SELECT *,a-LAG(a,1,0) OVER w AS da,b-LAG(b,1,0) OVER w AS db
 FROM best WINDOW w AS (PARTITION BY bot,book,level ORDER BY seed)
), snapshots AS (
 SELECT *,SUM(da) OVER w AS balance_a,SUM(db) OVER w AS balance_b
 FROM gains WINDOW w AS (PARTITION BY bot,book ORDER BY t ROWS UNBOUNDED PRECEDING)
), histories AS (
 SELECT bot,book,SUM(raw) AS points_a,SUM(altpay) AS points_b,
        MAX(balance_a) AS final_a,MAX(balance_b) AS final_b,
        MIN(CASE WHEN balance_a>=:threshold THEN t END) AS first_a,
        MIN(CASE WHEN balance_b>=:target THEN t END) AS first_b,
        SUM(da<0 OR db<0 OR da>raw OR db>altpay) AS errors
 FROM snapshots GROUP BY bot,book
)
SELECT COUNT(*) AS books,SUM(points_a) AS raw,SUM(points_b) AS price,
       SUM(final_a) AS base,SUM(final_b) AS proposal,SUM(final_a!=final_b) AS changed,
       COUNT(first_a) AS hitA,COUNT(first_b) AS hitB,
       SUM(CASE WHEN first_b<first_a THEN 1 ELSE 0 END) AS earlier,
       SUM(CASE WHEN first_b>first_a THEN 1 ELSE 0 END) AS later,
       SUM(CASE WHEN first_a=first_b THEN 1 ELSE 0 END) AS same,
       SUM(first_a IS NULL AND first_b IS NOT NULL) AS added,
       SUM(first_a IS NOT NULL AND first_b IS NULL) AS lost,
       SUM(first_a IS NULL AND first_b IS NULL) AS neither,
       SUM(errors) AS errors
FROM histories;
