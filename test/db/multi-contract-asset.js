import assert from 'assert';
import fs from 'fs';
import path from 'path';

import config from '../../config.js';

import editionSvc from '../../services/EditionService.js';
import burnSvc from '../../services/BurnService.js';
import artworkSvc from '../../services/ArtworkService.js';
import assetSvc from '../../services/AssetService.js';
import imgSvc from '../../services/ImgService.js';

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
    const editionFolder = path.join(imgFolder, 'edition');
    const editionImg = path.join(editionFolder, `${editionId}.jpg`);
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
    const markedImg = path.join(editionFolder, `${editionId}-main.jpg`);
    await imgSvc.setEditionImg(editionId, fs.createReadStream(markedImg));
    const burnImg = path.join(imgFolder, 'burn', editionId, `${newRank}.jpg`);
    const burnHash = await hashfile(burnImg);
    assert.strictEqual(
      burnHash,
      '70a74e03fbd95031fede185992a98d30eeb87dd579d31af53d3250c2374f38c5',
    );
    const editionHash = await hashfile(editionImg);
    assert.strictEqual(
      editionHash,
      'ef4442f9ace5c56c5861947747c30905aabef38f639639c6a775c818da7959cd',
    );
  });
});
