import assert from 'assert';
import path from 'path';
import { execFileSync } from 'child_process';

import assetSvc from '../../services/AssetService.js';
import config from '../../config.js';

import hashfile from '../helpers/hashfile.js';

describe('Invoice', () => {
  it('Generates an invoice', async () => {
    await assetSvc.generateInvoice(
      'MP220000001',
      '24-may-1970',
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
      '0x54C4F4E3882087E9C24E4D5F57BC447B15CAE88A0DE4C2E96D4079F9D41C1CA5.pdf',
    );
    execFileSync('sed', ['-i', '/CreationDate/s/[0-9]\\+//', pdfFile]);
    const pdfHash = await hashfile(pdfFile);
    //  Varies depending on Font it chosses to use... Both versions were
    // checked manually.
    const validHashes = [
      'e4f1021d25b280d640bcca956e44b67a908bfe269a164af15efbd2cdc6b485b2',
      'f0876b9e74c266a881ff573cd04b964ce43155f222aec58dca222d4f831d3c73',
    ];
    assert.ok(validHashes.includes(pdfHash), `Unexpected hash: ${pdfHash}`);
  });
});
