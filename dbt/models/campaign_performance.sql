select campaign,
  sum(cost) as cost, sum(revenue) as revenue,
  sum(clicks) * 100.0 / nullif(sum(impressions), 0) as ctr,
  sum(cost) / nullif(sum(clicks), 0) as cpc,
  sum(cost) / nullif(sum(conversions), 0) as cpa,
  sum(revenue) / nullif(sum(cost), 0) as roas
from {{ ref('stg_daily_metrics') }}
group by campaign
