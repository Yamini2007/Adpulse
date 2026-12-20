select campaign, region, cast(day as date) as day, impressions, clicks, conversions, cost, revenue
from {{ source('app', 'daily_metrics') }}
