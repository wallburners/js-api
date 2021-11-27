const assetSvc = require('../services/AssetService');

class Edition {
  constructor(row) {
    this.id = `${row.edition_id}`;
    this.img = assetSvc.editionImg(row.edition_id);
    this.techdetails = JSON.parse(row.edition_description);
    this.total = row.total;
    this.left = row.burnleft;
    if (row.charity_pct) {
      this.charity = {
        percentage: row.charity_pct,
        name: row.charity_name,
      };
    }
  }
}

module.exports.Edition = Edition;
