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
      '0000001.pdf',
    );
    execFileSync('sed', ['-i', '/CreationDate/s/[0-9]\\+//', pdfFile]);
    const pdfHash = await hashfile(pdfFile);
    //  Varies... All versions were checked manually.
    const validHashes = [
      '743b3625d25ef7f396ef5febadd2a27a585e4e89e980a78e14f5ec2277f5a9e0',
      '19f9f808c6f16d4edeb1befa5ded522f27bff457775832e1a68fb2304044d857',
      '50645ed54f8fa8ff144e1342ba49365911a9cb4b51d3d676cf202d3f887615cb',
      '40c2a0cec10dc28aaa48c1a3836cb6fee1f5fbaf4a21d1d20acf7561a314590e',
      '2e5ce32bfb621d22566bd86c5b665ea5cc8d4ab91282a3c4ec3913b50274f4ef',
      'b0bc7a90a29e871ec16134a83b34fc6d096f144aa9255a163d26aa1894bbc11b',
    ];
    assert.ok(validHashes.includes(pdfHash), `Unexpected hash: ${pdfHash}`);
  });
});
