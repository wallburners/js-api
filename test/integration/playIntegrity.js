import crypto from 'crypto';
import assert from 'assert';
import fetch from 'node-fetch';

import testConfig from '../config.js';

const CURVE = 'prime256v1';

describe('Burn host checks play integrity', () => {
  //  Generated on an actual device. Yhe dev version does not check the
  // timestamp of the nonce included in the integrity token. That is way
  // this token is valid. The nonce is not but this is enough to test
  // the call to google decode integrity API.
  it('Correct app header for Android', async () => {
    const ecdh = crypto.createECDH(CURVE);
    const pubKey = ecdh.generateKeys('hex');
    const res = await fetch(`${testConfig.server}/burnhost`, {
      method: 'put',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer android.io.personalnft.view=eyJhbGciOiJBMjU2S1ciLCJlbmMiOiJBMjU2R0NNIn0.myMie-h3tXCGx3Cg7Hae6W4j9WnlDkP9OzCbrjJc0gkyI7Gd1WYccA.cxHg1-hsnxAIfOdq.iBaQxIdY8kp6xG_STq6HeYj3QuTFV2boZzX4hC-kNGbFgCNbgDN9gSDOJi4K1U2MyzSai0W0X2aNNCRh_LSv-ZpuWUbux0jHHM1m6Q9TNtnFpeT2RzB6UuNeJY93CT8sigW_r7tv-n0CzcJ53go8Y2ifFUeS0f5nGdynm7U185IV2a61la0PvY-MbxMSZqRolexM8MuoHtjxoqf2Up1h0mLpwyWh0iLTPRFahHsXUR3_M81KP4ODzaVmQX1LqRE1e9407zX0mCnDJ3I3WQmxnCZFV4LAUK-ZnlTjJ8nmhX4zqRuYRw3IOd8U386F9mIXpXjUNAFkh70cV_fgR17eGMODbx9OAKdEscqBmD5h260bD9_ecrxGAvqStw6xRj6YGjDZQsq62jcqONlA5kxJ32Fl1mO5ynNAW8cNEQybCQq6U_9dL98kNcuY5oSIHHlwtBJRSDztT26wkIneyAvpXNVtPpSVgnt1tlk7ZpHoeHxwWmj67xTUoAhMgPPB4fq75Tbiqit8HYIGVocfqEiLePRYwpuOVcRVdJjVY4vyw3XPSxPuw7PUhDlrXPRs-SN6BIm8KkngVhzSTOupfhKnOUCax_7nGd0RAILCMoj8XfpaxcPg1D3Kdn9si6R11AZr7SrSe9yHxxSCbOEI0KJaeyyJCRnNEalDScW5KENUnmCIMQ5KXEBtF7GtwkPQ-nTApmAyOCDMA7Eeju3BV7rp5PMVnMip-e0CJ4-enRCrxM23c83aJNuU7RqTv2Ynpo8HP5eXfF2sj_WVllgwGstoo2CSvnlpCI1gEH3D0obLF0VotDjgbXCAHY1_mNmk25u73lo7Ri5rgkBvS7TNY8P3m4gB0FrmosBGxaO1kzXdJvqMP2tvoXjCcyXLw-zulb7xFE00XVkpXUoHFbN2S_2K7WkeURV2LcH_F75uFAJb3pi2jEK6SJHNFHKY4Y3T85zueNuq9UyZsaeWNV3ovqXaLiDAYWuuFxbBA5RESoYiuU9CBwVhb0vIFL7im_CO5oap6jLg190cM0gYvZ5jOj152AH7HfGCSA9Up3VqA1ovFvcNHloX_sYJgWwz9_idJ9hpgjouj7J8-T_qyM0ENyqZiJTxw9wQdD_fqgs04H_BJ1RyxjHQgWxxfjUPCcaiP86nOJSxX0aOTQszoZCfzpZQogvl66k.HSo5AdZH-y1VSN5IgLms6A',
      },
      body: JSON.stringify({
        signednonce: 'invalid-invalid-invalid',
        publickey: `0x${pubKey}`,
      }),
    });
    //  The nonce is not valid, so a conflict error is expected
    assert.strictEqual(res.status, 409);
  });
});
