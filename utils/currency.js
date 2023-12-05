function divRound(p, q) {
  // Adds q / 2n to have rounding and not floor.
  return (p + q / 2n) / q;
}

function toEuroCent(weiPrice, myRate) {
  if (BigInt(weiPrice) === 0n) {
    return 0;
  }
  const eurocent = divRound(
    BigInt(weiPrice) * BigInt(Math.round(myRate * 100)),
    1000000000000000000n,
  );
  return eurocent === 0n ? 1 : Number(eurocent);
}

function toReadable(amount, currencyMultiplier = 18) {
  const full = amount.toString().padStart(currencyMultiplier + 1, '0');
  const decimal = full.slice(0, -currencyMultiplier).replace(/^0*/, '');
  const dec = (decimal === '') ? '0' : decimal;
  const frac = full.slice(-currencyMultiplier).replace(/0*$/, '');
  if (frac !== '') {
    return [dec, frac].join('.');
  }
  return dec;
}

export { toReadable, toEuroCent };
