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
      '0x54C4F4E3882087E9C24E4D5F57BC447B15CAE88A0DE4C2E96D4079F9D41C1CA5',
      'Girl with balloon and liberté',
      'unique',
      1,
      1,
      '1000000000000000000',
      'ETH',
      18,
      327106,
      'wallburners.art',
    );
    const pdfFile = path.join(
      config.asset.folder,
      'invoices',
      '0000001.pdf',
    );
    execFileSync('sed', ['-i', '/CreationDate/s/[0-9]\\+//', pdfFile]);
    const pdfHash = await hashfile(pdfFile);
    //  Varies depending on Font it chosses to use... Both versions were
    // checked manually.
    const validHashes = [
      'efeb7d898968c9930036dcc0e5eea4a5be5051af7afe1a7f9045e3a7e94c8c00',
      'cb1b3068fd2f19e5e8f5c01099cd32956ed03e6bac7de678e8324a16ecf5ee93',
    ];
    assert.ok(validHashes.includes(pdfHash), `Unexpected hash: ${pdfHash}`);
  });
});
