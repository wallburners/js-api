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

function toWei(eurCentPrice, myRate) {
  if (eurCentPrice === 0) {
    return 0n;
  }
  const wei = BigInt(Math.round(myRate * 10000000000000000 * eurCentPrice));
  return wei;
}

function toReadable(amount, currencyMultiplier = 18, maxDigits = 6) {
  const full = amount.toString().padStart(currencyMultiplier + 1, '0');
  const decimal = full.slice(0, -currencyMultiplier).replace(/^0*/, '');
  const dec = (decimal === '') ? '0' : decimal;
  const frac = full.slice(-currencyMultiplier).replace(/0*$/, '');
  if (frac !== '') {
    return [dec, frac.substr(0, maxDigits)].join('.');
  }
  return dec;
}

function toDualPrice(weiPrice, eurCentPrice, crypto2EuroRate) {
  if (eurCentPrice === null) {
    if (weiPrice === null) {
      return { wei: null, eurCent: null };
    }
    return {
      wei: BigInt(weiPrice).toString(),
      eurCent: toEuroCent(weiPrice, crypto2EuroRate),
    };
  }
  if (weiPrice === null) {
    return {
      wei: toWei(eurCentPrice, 1 / crypto2EuroRate).toString(),
      eurCent: eurCentPrice,
    };
  }
  return { wei: BigInt(weiPrice).toString(), eurCent: eurCentPrice };
}

export {
  toReadable,
  toEuroCent,
  toWei,
  toDualPrice,
};
