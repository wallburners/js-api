import assert from 'assert';
import fs from 'fs';
import path from 'path';

import config from '../../config.js';

import editionSvc from '../../services/EditionService.js';
import burnSvc from '../../services/BurnService.js';
import artworkSvc from '../../services/ArtworkService.js';
import assetSvc from '../../services/AssetService.js';

import hashfile from '../helpers/hashfile.js';

describe('Exported assets in multi-contract', () => {
  it('Make sure watermark and name are from customer', async () => {
    const artworkId = await artworkSvc.createArtwork({
      name: 'Artwork for second smart contract',
      rawdescription: { en: 'Work for the other smart contract' },
      timestamp: new Date('2022-01-01').getTime() / 1000,
      contractid: 2,
    });
    const editionId = await editionSvc.createEdition({
      artworkId,
      description: { en: 'any description will do' },
    });
    const newRank = await burnSvc.createBurn(editionId);
    const pfp = path.join(
      config.asset.folder,
      'img',
      'burn',
      `${editionId}.jpg`,
    );
    if (fs.existsSync(pfp)) {
      fs.unlinkSync(pfp);
    }
    await assetSvc.setAsset(
      editionId,
      'main',
      fs.createReadStream(path.join(
        config.asset.folder,
        'private',
        '2',
        'main.png',
      )),
      true,
    );
    const imgFolder = path.join(config.asset.folder, 'img');
    const burnImg = path.join(imgFolder, 'burn', editionId, `${newRank}.jpg`);
    const burnHash = await hashfile(burnImg);
    assert.strictEqual(
      burnHash,
      '360da2787f672a47c24f4df5e50751050f895e55ab87d0098f74b209333870ff',
    );
    const editionImg = path.join(imgFolder, 'edition', `${editionId}.jpg`);
    const editionHash = await hashfile(editionImg);
    assert.strictEqual(
      editionHash,
      '61b67ea7c6651338a995ac43d61b3648ded2bf8b25f7480284f307af658d5fb9',
    );
  });
});
