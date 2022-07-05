-- Should be empty.
SELECT tag.tag, tag.dns, collector.email, collector.dns
FROM tag, collector_tag, collector
WHERE tag.tag=collector_tag.tag
AND collector_tag.collector_id=collector.id
AND collector.dns != tag.dns;
