import path from 'path';

import logger from '../utils/logger.js';
import TechnicalError from '../utils/TechnicalError.js';

import assetSvc from '../services/AssetService.js';

class Edition {
  constructor(row) {
    this.id = `${row.edition_id}`;
    this.img = assetSvc.editionImg(row.edition_id);
    if (row.edition_description) {
      this.techdetails = JSON.parse(row.edition_description);
    }
    this.total = row.total;
    this.left = row.burnleft;
    if (row.charity_pct) {
      this.charity = {
        percentage: row.charity_pct,
        name: row.charity_name,
      };
    }
    if (this.total) {
      this.setRareness();
    }
    if (row.previews) {
      this.exclusivepreviews = JSON.parse(row.previews).map((excl) => {
        const { name } = path.parse(excl.name);
        if (excl.type === assetSvc.ASSET_TYPE.VIDEO) {
          return {
            type: 'video',
            thumburl: assetSvc.thumbnail(this.id, name),
            trailerurl: assetSvc.trailer(this.id, name),
          };
        }
        if (excl.type !== assetSvc.ASSET_TYPE.IMG) {
          logger.error(`Unexpected ${excl.type} for preview. Assuming image.`);
        }
        return { type: 'image', thumburl: assetSvc.thumbnail(this.id, name) };
      });
    }
  }

  setRareness() {
    if (this.total === undefined) {
      throw new TechnicalError('Setting rareness code without total.');
    }
    if (this.total === 1) {
      this.rarenesscode = 'unique';
    } else if (this.total < 16) {
      this.rarenesscode = 'ultrarare';
    } else {
      this.rarenesscode = 'rare';
    }
  }
}

export default Edition;
