import assetSvc from '../services/AssetService.js';

class Edition {
  constructor(row) {
    this.id = `${row.edition_id}`;
    this.img = assetSvc.editionImg(row.edition_id);
    if (row.edition_name !== null) {
      this.name = row.edition_name;
    }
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

export default Edition;
