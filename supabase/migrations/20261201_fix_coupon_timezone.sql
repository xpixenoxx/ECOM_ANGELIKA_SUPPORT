-- Fix: Coupon valid_from/valid_until stored in UTC midnight instead of IST midnight.
-- new Date("2026-12-01") = 2026-12-01T00:00:00Z (UTC midnight = 05:30 AM IST)
-- But the user meant: valid_from = start of 01 Dec IST = 2026-11-30T18:30:00Z
--                     valid_until = end of 01 Dec IST = 2026-12-01T18:29:59Z
--
-- This patch fixes all coupons whose valid_from is exactly UTC midnight (00:00:00+00)
-- by shifting them back 5h30m to represent IST midnight correctly, and shifts
-- valid_until from UTC midnight to IST end-of-day (18:29:59 same UTC day).

-- Fix valid_from: shift any coupon where valid_from time-part is 00:00:00 UTC
-- to 18:30:00 of the PREVIOUS day (= IST midnight of that date).
UPDATE public.coupons
SET valid_from = (
  DATE_TRUNC('day', valid_from AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata'
)
WHERE valid_from IS NOT NULL
  AND EXTRACT(HOUR FROM valid_from AT TIME ZONE 'UTC') = 0
  AND EXTRACT(MINUTE FROM valid_from AT TIME ZONE 'UTC') = 0
  AND EXTRACT(SECOND FROM valid_from AT TIME ZONE 'UTC') = 0;

-- Fix valid_until: shift any coupon where valid_until time-part is 00:00:00 UTC
-- to 23:59:59 of the SAME calendar date in IST (= 18:29:59 UTC same day).
UPDATE public.coupons
SET valid_until = (
  (DATE_TRUNC('day', valid_until AT TIME ZONE 'Asia/Kolkata') + INTERVAL '23 hours 59 minutes 59 seconds')
  AT TIME ZONE 'Asia/Kolkata'
)
WHERE valid_until IS NOT NULL
  AND EXTRACT(HOUR FROM valid_until AT TIME ZONE 'UTC') = 0
  AND EXTRACT(MINUTE FROM valid_until AT TIME ZONE 'UTC') = 0
  AND EXTRACT(SECOND FROM valid_until AT TIME ZONE 'UTC') = 0;
