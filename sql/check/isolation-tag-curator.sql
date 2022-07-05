-- Should be empty.
SELECT tag.tag, tag.dns, curator.name, curator.dns
FROM tag, curator_tag, curator
WHERE tag.tag=curator_tag.tag
AND curator_tag.curator_id=curator.id
AND curator.dns != tag.dns;
