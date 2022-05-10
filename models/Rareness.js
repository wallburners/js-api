import TechnicalError from '../utils/TechnicalError.js';

class Rareness {
  constructor(total) {
    if (total === undefined || total < 0) {
      throw new TechnicalError(`Bad total to set rarenesscode: ${total}.`);
    }
    if (total >= 16) {
      this.rarenesscode = 'rare';
    } else if (total > 1) {
      this.rarenesscode = 'ultrarare';
    } else if (total === 1) {
      this.rarenesscode = 'unique';
    }
    // 0 means pre drop-date => rarenesscode is not defined
  }
}

export default Rareness;
