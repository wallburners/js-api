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
      'Girl with balloon',
      'Unique',
      1,
      1,
      1,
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
      'dbb792ee42c2c2edd5ba45812e2d81ce5068fd0593382555beb0168a8c39b475',
      'ab6a2d0cb0c5cb7684fae2e61ab687cb4d85033561cfa5f5833fb76c45f77f6c',
    ];
    assert.ok(validHashes.includes(pdfHash), `Unexpected hash: ${pdfHash}`);
  });
});
