SELECT * FROM collector WHERE EXISTS (
  SELECT eth_addr FROM pending_owner
  WHERE pending_owner.eth_addr=collector.eth_addr
);
