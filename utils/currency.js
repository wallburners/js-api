import BN from 'bn.js';

function toEuroCent(weiPrice, myRate) {
  const eurocent = new BN(weiPrice)
    .imuln(myRate)
    .divRound(new BN('10000000000000000'))
    .toNumber();
  return eurocent === 0 ? 1 : eurocent;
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
