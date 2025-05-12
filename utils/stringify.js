function stringify(o) {
  return JSON.stringify(
    o,
    (k, v) => (typeof v === 'bigint' ? v.toString() : v),
  );
}

export default stringify;
