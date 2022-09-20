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
    const imgFolder = path.join(config.asset.folder, 'img');
    const pfp = path.join(imgFolder, 'burn', `${editionId}.jpg`);
    if (fs.existsSync(pfp)) {
      fs.unlinkSync(pfp);
    }
    const editionImg = path.join(imgFolder, 'edition', `${editionId}.jpg`);
    if (fs.existsSync(editionImg)) {
      fs.unlinkSync(editionImg);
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
    const burnImg = path.join(imgFolder, 'burn', editionId, `${newRank}.jpg`);
    const burnHash = await hashfile(burnImg);
    assert.strictEqual(
      burnHash,
      '4e39b794aede21e99151ca5b9c0395d764c6dada162f4611a73c4ddcdffdb65c',
    );
    const editionHash = await hashfile(editionImg);
    assert.strictEqual(
      editionHash,
      '555b5d9cad13f55811eba629bfb6bbca42b084645f74f8807c88c0e8e202f9c9',
    );
  });
});
