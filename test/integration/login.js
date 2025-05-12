import assert from 'assert';
import fetch from 'node-fetch';

import sql from '../../utils/db.js';

import contractSvc from '../../services/ContractService.js';

import testConf from '../config.js';
import ensureWalletCollector from '../helpers/setupAccount.js';

const contractInfo = await contractSvc.getContractByDns('wallburners.art');
const contract = await contractInfo.smartContract();
const [account] = await contract.getSigners();
describe('login and authorization headers', () => {
  it('get challenge and sign it', async () => {
    let res = await fetch(`${testConf.server}/login`);
    assert.equal(res.status, 401);
    const authenticateHdr = res.headers.get('www-authenticate');
    // Needed during dev. Not in prod.
    const acExposeHdr = res.headers.get('access-control-expose-headers');
    assert.strictEqual(acExposeHdr, 'WWW-Authenticate');
    const bearerStart = 'Bearer realm="wbr", challenge="';
    assert.ok(authenticateHdr.startsWith(bearerStart));
    const collectorId = await ensureWalletCollector(await account.getAddress());
    const challenge = authenticateHdr.slice(bearerStart.length, -1);
    const signed = await contract.signWithEOA(challenge, account);
    res = await fetch(`${testConf.server}/login`, {
      headers: { Authorization: `Bearer wbr.${challenge}.${signed}` },
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.level, 'strong');
    assert.equal(body.collectorId, collectorId);
  });

  it('Send old header', async () => {
    // This kind of string was raising an uncaught exception... :(
    const res = await fetch(`${testConf.server}/login`, {
      headers: { Authorization: 'Bearer wbr.Please sign this unique string to connect to 99cameras.club Tm2ODt/CNDWZLp3cnBWg+w==.U8box8CgizgkRT/SzA==.0xc9ff413dbd1f9fcb7406458cde770553cb4ded57c0277164c501100abaebf54f15288c95e7e3e17369e63f187be6961cbb7062582ed6a661073b54b83d9fb5a51b' },
    });
    assert.equal(res.status, 401);
  });

  it('login attempts with password', async () => {
    const collectorId = await ensureWalletCollector(await account.getAddress());
    const [[{ email }]] = await sql.query(
      'SELECT email FROM collector WHERE id=?',
      [collectorId],
    );
    const res = await fetch(`${testConf.server}/login`, {
      method: 'post',
      body: JSON.stringify({ email, password: 'thereisnorightpassword' }),
      headers: {
        Host: 'int.wallburners.art',
        'Content-Type': 'application/json',
      },
    });
    assert.strictEqual(res.status, 401);
  });
});
