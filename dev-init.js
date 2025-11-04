import fs from 'fs';
import path from 'path';
import mysql from 'mysql2';
import { spawnSync } from 'child_process';

import logger from './utils/logger.js';

import config from './config.js';

// Create a connection to the database
const cnx = mysql.createPool({
  host: config.db.host,
  user: config.db.user,
  password: config.db.password,
  multipleStatements: true,
});
const sql = cnx.promise();

function help() {
  process.stdout.write('node dev-initdb.js');
  cnx.end();
}

(async (argv) => {
  if (argv.length !== 2) {
    help();
    return;
  }
  await sql.query('DROP DATABASE IF EXISTS wallburners');
  const fileList = ['000-create.sql', '001-whitelist.sql',
    '002-pending-owner.sql', '003-admin-users.sql', '004-multi-contract.sql',
    '005-multi-contract-step2.sql', '006-asset-size.sql', 'test-data/001.sql',
    'setSizeForAssets.js', '007-asset-size-step2.sql', 'dev-init-contract.js',
    '008-admin-rights.sql', '009-dns-isolation.sql',
    '010-dns-isolation-step2.sql', 'test-data/002.sql',
    '011-any-contract.sql', '012-any-contract-step2.sql',
    '013-reveal.sql', 'test-data/003.sql', '014-more-reveal.sql',
    '015-credit-card.sql', '016-credit-card-step2.sql',
    '017-email-whitelist.sql', '018-specific-img.sql',
    '019-signedcopy-wallet.sql', '020-model3d.sql',
    '021-invoice-per-brand.sql', '022-limit-mint.sql', '023-app-attest.sql',
    '024-nullbirthdate.sql', '025-epub.sql', '026-polygon.sql',
    'dev-init-polygon-contract.js', '027-infinite-supply.sql',
    '028-square-per-contract.sql', '029-price-in-eur.sql',
  ];
  for (let i = 0; i < fileList.length; i++) {
    const f = fileList[i];
    if (f.slice(-4) === '.sql') {
      logger.debug(`Running SQL script sql/${f}`);
      const query = fs.readFileSync(path.join('sql', f), { encoding: 'utf-8' });
      // eslint-disable-next-line no-await-in-loop
      await sql.query(query);
    } else if (f.slice(-3) === '.js') {
      logger.debug(`Running JS script scripts/${f}`);
      spawnSync('node', [`scripts/${f}`], { stdio: 'inherit' });
    } else {
      logger.error(`Script ${f} ignored`);
    }
  }
  cnx.end();
  spawnSync('rm', ['-rf', 'sample-assets'], { stdio: 'inherit' });
  spawnSync('git', ['restore', 'sample-assets'], { stdio: 'inherit' });
})(process.argv);
