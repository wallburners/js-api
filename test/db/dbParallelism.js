import assert from 'assert';

import sql from '../../utils/db.js';
import logger from '../../utils/logger.js';

describe('parrallel DB calls', () => {
  async function shortQuery() {
    const start = Date.now();
    await sql.query('SELECT @@server_id');
    return Date.now() - start;
  }
  async function bigQuery() {
    const start = Date.now();
    const [rows] = await sql.query(
      'SELECT * FROM collector, burn LIMIT 20000',
    );
    for (let i = 0; i < rows.length; i++) {
      const v = rows[i].artwork_id;
      if (v === 0) {
        logger.debug('Artwork with id 0');
      }
    }
    return Date.now() - start;
  }

  it('One connection can handle multiple requests in parralel', async () => {
    const bigSerial = await bigQuery();
    const shortSerial = await shortQuery();
    const [bigParallel, shortParallel] = await Promise.all([
      sql.runWithCnx(bigQuery),
      sql.runWithCnx(shortQuery),
    ]);
    assert.ok(
      Math.abs(shortParallel - shortSerial) < 100,
      `Short elapsed should not be very different in serial (${shortSerial}) and parallel (${shortParallel}) `,
    );
    assert.ok(
      shortParallel < (bigParallel + bigSerial) / 4,
      'Short should be at least twice as fast as big (avg)',
    );
  });
});
