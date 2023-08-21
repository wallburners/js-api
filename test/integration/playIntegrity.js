import crypto from 'crypto';
import assert from 'assert';
import fetch from 'node-fetch';

import testConfig from '../config.js';

import burnTransferSvc from '../../services/BurnTransferService.js';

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
        Authorization: 'Bearer android.io.personalnft.view=eyJhbGciOiJBMjU2S1ciLCJlbmMiOiJBMjU2R0NNIn0.SNaD4F3kT3mx2138bbNVP2NIzLpWuf6zMn7RDSuLbyRF5PRIKNLkpA.gu8SeMnwkjai5H84.2N2jwrHZmUs35YZw6F1O6A7WfMq8qF51hI2qZe4Lo0LZ64JCNTcLyMVjhYKJfjfMQRrf7vzw7tL4xlBc40_N2TPr5fnAdSTmbAn4m51XV_ax9z7mi0fYKq6PwA0ga4-9ybbEvekrkSR1p9wGhcyjXO40dJLvDA2njdfeuRl16Qm8AKTlwTYxwWbyhBV8zO637eFp-rnJbtMBz0GuEPmuXMxkeIkitiW26lSon75tfYGHYQZydgbzwb-JsN61Zzro2gS8vK0cNw1dCbggw4zMELlbxfu15CuyInm47aT1ATmAWhbpXc25-9nkqUFRiVvdNYjDRNqsFFjokr6F85MGb02QXfE4ZsWEWwGpV23EdHmisLgZ0H4VBnu1aNbK_WRBDBP5YswThSc5zw1dqXab-hXJ14adZ-WOFQO2xs9gAujm_EcKH_3JfMFKuPUTmR0hIMDVGMjmJvNoiQzMK_bcsksohg7go5GmOVRghO8YxO9Is6VTNK8L9amSligHHZV-KZE6QQFoZfQ6XuzB1yk-JB7NL10j6jWcGK90MFqlc2_P3qj6hXT8MELxqrn6acBBFFSJjEutuxeqN7BYT5zBElYwkQSglk4WhpaGN-YuyOCFXg5rzQAGFB40RvRx6jwVFnD_6MQxNUYUQwbP7PkUDGvXE4RtvxFTdkQHjtEZDwWonm7iBXRiffwnpYGoVUASS0YDn5HB4wPSnKX_zYer7mG4M6wYUrbFbkZpKHV5q5qwrNXQFQLkDJP7cbkoBYQGEGerPP4QhF1GDLxnuNGxaG1Om2nvu4j0zIhbaRyRKAHa1uvMPpHcay_05OCgwwPFx_dthJNqiLRxul8hyorEDfZqTuocnD5qSPh4YJdH5flnRWEAKlY2KPBrD4SYPL9IVQvNZ5Q8eqw9AIsXvQWq7nYO1R6NO0IlNvHyWXI7ErDryINsmk0r0erRgb2lT5HGSdbWMUvmvD85_wPLIa6mNYIEi4aSemFBnJrCO_kbbZJQOpt6OeCWEHQlF5MvdWmWBCmIswzP7nemFnmcu_8VrH6I2RMx8AtCEKLBWuBx7fifv9FGy1UDnDEr0aZm89rl-D8Aj69MobygWU3msDtJ_Js2095TzkwnKve-PgBv67CwyS7wmfwml8ILRZ5oR-1M104ZYJaHM2e_AOiMblXPpOHv118.WoqdwfsRo0KZWQ3jQIyfvA',
      },
      body: JSON.stringify({
        signednonce: 'invalid-invalid-invalid',
        publickey: `0x${pubKey}`,
      }),
    });
    //  The nonce is not valid, so a conflict error is expected
    assert.strictEqual(res.status, 409);
  });

  it('Invalid header', async () => {
    const ecdh = crypto.createECDH(CURVE);
    const pubKey = ecdh.generateKeys('hex');
    const res = await fetch(`${testConfig.server}/burnhost`, {
      method: 'put',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer android.io.personalnft.view=eyJhbGciOiJBMjU2S1BADHEADERiOiJBMjU2R0NNIn0.SNaD4F3kT3mx2138bbNVP2NIzLpWuf6zMn7RDSuLbyRF5PRIKNLkpA.gu8SeMnwkjai5H84.2N2jwrHZmUs35YZw6F1O6A7WfMq8qF51hI2qZe4Lo0LZ64JCNTcLyMVjhYKJfjfMQRrf7vzw7tL4xlBc40_N2TPr5fnAdSTmbAn4m51XV_ax9z7mi0fYKq6PwA0ga4-9ybbEvekrkSR1p9wGhcyjXO40dJLvDA2njdfeuRl16Qm8AKTlwTYxwWbyhBV8zO637eFp-rnJbtMBz0GuEPmuXMxkeIkitiW26lSon75tfYGHYQZydgbzwb-JsN61Zzro2gS8vK0cNw1dCbggw4zMELlbxfu15CuyInm47aT1ATmAWhbpXc25-9nkqUFRiVvdNYjDRNqsFFjokr6F85MGb02QXfE4ZsWEWwGpV23EdHmisLgZ0H4VBnu1aNbK_WRBDBP5YswThSc5zw1dqXab-hXJ14adZ-WOFQO2xs9gAujm_EcKH_3JfMFKuPUTmR0hIMDVGMjmJvNoiQzMK_bcsksohg7go5GmOVRghO8YxO9Is6VTNK8L9amSligHHZV-KZE6QQFoZfQ6XuzB1yk-JB7NL10j6jWcGK90MFqlc2_P3qj6hXT8MELxqrn6acBBFFSJjEutuxeqN7BYT5zBElYwkQSglk4WhpaGN-YuyOCFXg5rzQAGFB40RvRx6jwVFnD_6MQxNUYUQwbP7PkUDGvXE4RtvxFTdkQHjtEZDwWonm7iBXRiffwnpYGoVUASS0YDn5HB4wPSnKX_zYer7mG4M6wYUrbFbkZpKHV5q5qwrNXQFQLkDJP7cbkoBYQGEGerPP4QhF1GDLxnuNGxaG1Om2nvu4j0zIhbaRyRKAHa1uvMPpHcay_05OCgwwPFx_dthJNqiLRxul8hyorEDfZqTuocnD5qSPh4YJdH5flnRWEAKlY2KPBrD4SYPL9IVQvNZ5Q8eqw9AIsXvQWq7nYO1R6NO0IlNvHyWXI7ErDryINsmk0r0erRgb2lT5HGSdbWMUvmvD85_wPLIa6mNYIEi4aSemFBnJrCO_kbbZJQOpt6OeCWEHQlF5MvdWmWBCmIswzP7nemFnmcu_8VrH6I2RMx8AtCEKLBWuBx7fifv9FGy1UDnDEr0aZm89rl-D8Aj69MobygWU3msDtJ_Js2095TzkwnKve-PgBv67CwyS7wmfwml8ILRZ5oR-1M104ZYJaHM2e_AOiMblXPpOHv118.WoqdwfsRo0KZWQ3jQIyfvA',
      },
      body: JSON.stringify({
        signednonce: 'invalid-invalid-invalid',
        publickey: `0x${pubKey}`,
      }),
    });
    assert.strictEqual(res.status, 401);
  });
});

describe('Responses from google API', () => {
  function getBaseResp() {
    return {
      tokenPayloadExternal: {
        requestDetails: {
          requestPackageName: 'io.personalnft.view',
          timestampMillis: Date.now() - 1000,
          nonce: 'mPjzd8Kcacq1smLWJcX63xYO-pFuiCUL6v6z2YzbUsoZNskLJ0nlGpwNJe_0MVECbHefhxZ-0d53c2ece6379b1dca92aab0a61447e094cf2afd9bd7399e39a5c64ebcc61eed9796acb87de732acaecc56195c28b13bdb3870e06bbf48d9a0d9a65e6b828ef5',
        },
        appIntegrity: {
          appRecognitionVerdict: 'PLAY_RECOGNIZED',
          packageName: 'io.personalnft.view',
          certificateSha256Digest: [
            '-sYXRdwJA3hvue3mKpYrOZ9zSPC7b4mbgzJmdZEDO5w',
          ],
          versionCode: '51',
        },
        deviceIntegrity: {
          deviceRecognitionVerdict: ['MEETS_DEVICE_INTEGRITY'],
        },
        accountDetails: { appLicensingVerdict: 'LICENSED' },
      },
    };
  }
  const hostPubKey = '0x040d53c2ece6379b1dca92aab0a61447e094cf2afd9bd7399e39a5c64ebcc61eed9796acb87de732acaecc56195c28b13bdb3870e06bbf48d9a0d9a65e6b828ef5';

  it('DEPRECATED valid response', async () => {
    const resp = getBaseResp();
    resp.tokenPayloadExternal.requestDetails.nonce = 'uRGLDhhy5knMbzc7ov-bbyONB3ll3UDeCcSe_-ZXONmj-zZ09qC-s_-aEOnkgmswOvBFF6OY';
    burnTransferSvc.forTesting.checkPlayIntegrityResponse(
      resp,
      '11111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111111',
    );
  });

  it('New valid response', async () => {
    burnTransferSvc.forTesting.checkPlayIntegrityResponse(
      getBaseResp(),
      hostPubKey,
    );
  });

  it('Bad resquest package', async () => {
    const resp = getBaseResp();
    resp.tokenPayloadExternal.requestDetails.requestPackageName = 'wtf';
    try {
      burnTransferSvc.forTesting.checkPlayIntegrityResponse(resp, hostPubKey);
      assert.fail('Bad request package name');
    } catch (e) {
      assert.ok(
        e instanceof burnTransferSvc.NotAppHostingError,
        'NotAppHostingError expected',
      );
    }
  });

  it('Bad timestamp', async () => {
    const resp = getBaseResp();
    resp.tokenPayloadExternal.requestDetails.timestampMillis = Date.now() - 86400 * 1000;
    try {
      burnTransferSvc.forTesting.checkPlayIntegrityResponse(resp, hostPubKey);
      assert.fail('Bad request timestamp');
    } catch (e) {
      assert.ok(
        e instanceof burnTransferSvc.NotAppHostingError,
        'NotAppHostingError expected',
      );
    }
  });

  it('Bad app integrity', async () => {
    const resp = getBaseResp();
    resp.tokenPayloadExternal.appIntegrity.appRecognitionVerdict = 'UNEVALUATED';
    try {
      burnTransferSvc.forTesting.checkPlayIntegrityResponse(resp, hostPubKey);
      assert.fail('Bad app recongition verdict');
    } catch (e) {
      assert.ok(
        e instanceof burnTransferSvc.NotAppHostingError,
        'NotAppHostingError expected',
      );
    }
  });

  it('Bad package', async () => {
    const resp = getBaseResp();
    resp.tokenPayloadExternal.appIntegrity.packageName = 'wtf';
    try {
      burnTransferSvc.forTesting.checkPlayIntegrityResponse(resp, hostPubKey);
      assert.fail('Bad real package name');
    } catch (e) {
      assert.ok(
        e instanceof burnTransferSvc.NotAppHostingError,
        'NotAppHostingError expected',
      );
    }
  });

  it('Bad device integrity', async () => {
    const resp = getBaseResp();
    resp.tokenPayloadExternal.deviceIntegrity.deviceRecognitionVerdict = [];
    try {
      burnTransferSvc.forTesting.checkPlayIntegrityResponse(resp, hostPubKey);
      assert.fail('Bad device recongition verdict');
    } catch (e) {
      assert.ok(
        e instanceof burnTransferSvc.NotAppHostingError,
        'NotAppHostingError expected',
      );
    }
  });

  it('Bad account integrity', async () => {
    const resp = getBaseResp();
    resp.tokenPayloadExternal.accountDetails.appLicensingVerdict = 'UNLICENSED';
    try {
      burnTransferSvc.forTesting.checkPlayIntegrityResponse(resp, hostPubKey);
      assert.fail('Bad app licensing verdict');
    } catch (e) {
      assert.ok(
        e instanceof burnTransferSvc.NotAppHostingError,
        'NotAppHostingError expected',
      );
    }
  });
});
