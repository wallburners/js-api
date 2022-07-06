-- Collection prospects must be per dns because collection is per dns
SELECT email, tag, dns, created FROM prospect
WHERE tag IS NOT NULL
AND dns IS NULL;
