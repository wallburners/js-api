import assert from 'assert';
import path from 'path';
import { execFileSync } from 'child_process';

import assetSvc from '../../services/AssetService.js';
import config from '../../config.js';

import hashfile from '../helpers/hashfile.js';

describe('Invoice', () => {
  it('Generates an invoice', async () => {
    await assetSvc.generateInvoice(
      1,
      new Date('1970-05-24T11:15'),
      '54C4F4E3882087E9C24E4D5F57BC447B15CAE88A0DE4C2E96D4079F9D41C1CA5',
      'Girl with balloon and liberté',
      'unique',
      1,
      1,
      '1000000000000000000',
      'ETH',
      18,
      327106,
      'wallburners.art',
      'Mighty Collector',
    );
    const pdfFile = path.join(
      config.asset.folder,
      'invoices',
      'wallburners.art',
      '0000001.pdf',
    );
    execFileSync('sed', ['-i', '/CreationDate/s/[0-9]\\+//', pdfFile]);
    const pdfHash = await hashfile(pdfFile);
    //  Varies... All versions were checked manually.
    const validHashes = [
      '3c444a82d449361369d007fc3a37bfa19c4b3ee9f0e2462e0bebcd455af158a2',
      'c8c3e33fcd1197979df66e26a24e737a9a094f1eaf695712a92feecbc516ec6a',
      '1d0b03ca398335a96efb1dcd818274225476981f67a05452c729b436124c91aa',
      'd0fb40924cc1eb4f888c5f2e6374f21e64891fc7da1eaeb84507b0027676fbe3',
      '5e8d54ba6b31482529e21058ba375c0804d9026f5f6a0ae6466a6fbeec9ff693',
      '2c902dd1188f1a55d665641288f8bfd36ec3ee5cf0339edcd26c1704259ae09c',
    ];
    assert.ok(validHashes.includes(pdfHash), `Unexpected hash: ${pdfHash}`);
  }).timeout(3000);
});
