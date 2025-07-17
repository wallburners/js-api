import path from 'path';

import logger from '../utils/logger.js';

import imgSvc from '../services/ImgService.js';
import assetSvc from '../services/AssetService.js';

import Rareness from './Rareness.js';

class Edition {
  constructor(row) {
    this.id = `${row.edition_id}`;
    this.img = imgSvc.editionImg(row.edition_id, row.dns);
    this.profileimg = imgSvc.profileImgForApp(
      row.edition_id,
      row.dns,
      row.img_is_profile_pic,
    );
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
    if (row.infinite_supply_wei_price) {
      this.infinitesupplyprice = row.infinite_supply_wei_price;
    }
    if (this.total) {
      this.setRareness();
    }
    if (row.previews !== undefined) {
      if (row.previews === null) {
        this.exclusivepreviews = [];
      } else {
        const raw = JSON.parse(row.previews);
        const sorted = raw.sort(assetSvc.exclusiveContentSorter);
        const res = sorted.map((excl) => {
          const { name } = path.parse(excl.name);
          if (excl.type === assetSvc.ASSET_TYPE.VIDEO) {
            return {
              type: 'video',
              thumburl: assetSvc.thumbnail(this.id, name, row.dns),
              trailerurl: assetSvc.trailer(this.id, name, row.dns),
            };
          }
          if (![
            assetSvc.ASSET_TYPE.IMG,
            assetSvc.ASSET_TYPE.DEFAULT_IMG,
          ].includes(excl.type)) {
            logger.error(`Unexpect ${excl.type} for preview. Assuming image.`);
          }
          return {
            type: 'image',
            thumburl: assetSvc.thumbnail(this.id, name, row.dns),
          };
        });
        this.exclusivepreviews = res;
      }
    }
    this.haswhitelist = row.has_whitelist === 1;
  }

  setRareness() {
    this.rarenesscode = (new Rareness(this.total)).rarenesscode;
  }
}

export default Edition;
