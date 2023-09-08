import crypto from 'crypto';
import cbor from 'cbor';
import {
  fromBER,
  Constructed,
  Integer,
  ObjectIdentifier,
  OctetString,
  Sequence,
  Set,
} from 'asn1js';

import logger from './logger.js';
import cipher from './cipher.js';

import config from '../config.js';

const XFER_SECRET = Buffer.from(config.xfer.secret_b64, 'base64');
// Allow device clock to be off by 1 minute.
const EXPIRE_HOST_TOKEN_DELAY_MS = 60 * 1000;

class NotAppHostingError extends Error {
  constructor(...args) {
    super(...args);
    if (args[1] === true) {
      this.regenKey = true;
    }
    this.challenge = cipher.crypt(
      ['appChallenge', Date.now()].join('-'),
      XFER_SECRET,
    );
  }

  static checkChallenge(encrypted, devBypass = false) {
    let s;
    let timestamp;
    try {
      let ts;
      [s, ts] = cipher.decrypt(encrypted, XFER_SECRET).split('-');
      timestamp = parseInt(ts, 10);
    } catch (err) {
      logger.error(`Error decrypting nonce. ${err.message} ${err.stack}`);
      throw new NotAppHostingError(err.message);
    }
    if (s !== 'appChallenge') {
      throw new NotAppHostingError('Not appChallenge challenge');
    }
    const now = Date.now();
    if (timestamp > now || timestamp + EXPIRE_HOST_TOKEN_DELAY_MS < now) {
      if (devBypass) {
        logger.error('Invalid Integrity token BYPASSED in DEV');
      } else {
        throw new NotAppHostingError('Nonce expired');
      }
    }
  }
}

const trustAnchor = new crypto.X509Certificate(`
-----BEGIN CERTIFICATE-----
MIICITCCAaegAwIBAgIQC/O+DvHN0uD7jG5yH2IXmDAKBggqhkjOPQQDAzBSMSYw
JAYDVQQDDB1BcHBsZSBBcHAgQXR0ZXN0YXRpb24gUm9vdCBDQTETMBEGA1UECgwK
QXBwbGUgSW5jLjETMBEGA1UECAwKQ2FsaWZvcm5pYTAeFw0yMDAzMTgxODMyNTNa
Fw00NTAzMTUwMDAwMDBaMFIxJjAkBgNVBAMMHUFwcGxlIEFwcCBBdHRlc3RhdGlv
biBSb290IENBMRMwEQYDVQQKDApBcHBsZSBJbmMuMRMwEQYDVQQIDApDYWxpZm9y
bmlhMHYwEAYHKoZIzj0CAQYFK4EEACIDYgAERTHhmLW07ATaFQIEVwTtT4dyctdh
NbJhFs/Ii2FdCgAHGbpphY3+d8qjuDngIN3WVhQUBHAoMeQ/cLiP1sOUtgjqK9au
Yen1mMEvRq9Sk3Jm5X8U62H+xTD3FE9TgS41o0IwQDAPBgNVHRMBAf8EBTADAQH/
MB0GA1UdDgQWBBSskRBTM72+aEH/pwyp5frq5eWKoTAOBgNVHQ8BAf8EBAMCAQYw
CgYIKoZIzj0EAwMDaAAwZQIwQgFGnByvsiVbpTKwSga0kP0e8EeDS4+sQmTvb7vn
53O5+FRXgeLhpJ06ysC5PrOyAjEAp5U4xDgEgllF7En3VcE3iexZZtKeYnpqtijV
oyFraWVIyd/dganmrduC1bmTBGwD
-----END CERTIFICATE-----`);

function flatten(asn1, result = []) {
  if (asn1 instanceof Array) {
    asn1.forEach((a) => flatten(a, result));
  } else if (asn1 instanceof Sequence || asn1 instanceof Set
    || asn1 instanceof Constructed) {
    flatten(asn1.valueBlock.value, result);
  } else if (asn1 instanceof OctetString) {
    result.push(asn1.getValue());
  } else if (asn1 instanceof Integer) {
    result.push(asn1.valueBlock.valueDec);
  } else {
    result.push(asn1);
  }
  return result.length === 1 ? result[0] : result;
}

function filterOID(asn1, result = {}) {
  if (asn1 instanceof Sequence || asn1 instanceof Set
      || asn1 instanceof Constructed) {
    if (asn1.valueBlock.value.length === 2
      && asn1.valueBlock.value[0] instanceof ObjectIdentifier) {
      const oid = asn1.valueBlock.value[0].valueBlock.toString();
      result[oid] = flatten(asn1.valueBlock.value[1].valueBlock.value);
    } else {
      asn1.valueBlock.value.forEach((s) => filterOID(s, result));
    }
  }
  return result;
}

function parseAuthenticatorData(authBuffer) {
  const rpIdHash = authBuffer.slice(0, 32);
  const flags = authBuffer[32];
  // eslint-disable-next-line no-bitwise
  if ((flags & 64) !== 64) {
    const msg = `Unexpected flags in authData: ${flags}`;
    logger.warn(msg);
    throw new NotAppHostingError(msg);
  }
  const signCount = authBuffer.readUInt32BE(33);
  return { rpIdHash, signCount };
}

async function parseAuthData(authBuffer) {
  const { rpIdHash, signCount } = parseAuthenticatorData(authBuffer);
  const aaguid = authBuffer.slice(37, 53).toString('ascii');
  //  Develop version (appattestdevelop) not allowed.
  //  Check aaguid #8
  if (aaguid !== 'appattest\x00\x00\x00\x00\x00\x00\x00') {
    const msg = `Invalid aaguid in authData: ${aaguid}`;
    logger.warn(msg);
    throw new NotAppHostingError(msg);
  }
  const credentialIdLength = authBuffer.readUint16BE(53);
  const credentialId = authBuffer.slice(55, 55 + credentialIdLength);
  const credData = await cbor.decodeAll(
    authBuffer.slice(56 + credentialIdLength),
  );
  if (credData[0] !== 1 || credData[1] !== 2 // kty: EC2 key type
    || credData[2] !== 3 || credData[3] !== -7 // alg: E256 sig
    || credData[4] !== -1 || credData[5] !== 1 // crv: P-256 curve
    || credData[6] !== -2 || credData[8] !== -3) { // x and y
    const msg = `Invalid credentialData in authData: ${credData}`;
    logger.warn(msg);
    throw new NotAppHostingError(msg);
  }
  const credentialData = Buffer.concat([
    Buffer.from([0x04]),
    credData[7],
    credData[9],
  ]);
  return {
    rpIdHash,
    signCount,
    credentialId,
    credentialData,
  };
}

//  Comments reference
// https://developer.apple.com/documentation/devicecheck/validating_apps_that_connect_to_your_server.
// and #n references step n in this html page.
async function checkAttestationWithKey(challenge, hostPubKeyHex, attestBuf) {
  const [{ fmt, attStmt, authData }] = await cbor.decodeAll(attestBuf);
  if (
    fmt !== 'apple-appattest' || attStmt === undefined
    || attStmt.x5c === undefined || attStmt.receipt === undefined
    || authData === undefined
  ) {
    throw new NotAppHostingError('Invalid Key attestation syntax');
  }
  const { x5c, receipt } = attStmt;
  // Check certificate chain #1
  const certs = x5c.map((c) => new crypto.X509Certificate(c));
  certs.push(trustAnchor);
  const now = Date.now();
  if (certs[0].validFrom > now || certs[0].validTo < now) {
    throw new NotAppHostingError('Invalid dates for cert #0. Regen Key.', true);
  }
  for (let i = 0; i < certs.length - 1; i++) {
    if (!certs[i].checkIssued(certs[i + 1])) {
      logger.warn(`Certif #${i} ${certs[i]} not issued by ${certs[i + 1]}`);
      throw new NotAppHostingError('Invalid certificate chain');
    } else {
      logger.debug(`Certificate ${i} issued by certificate ${i + 1}`);
    }
    if (certs[i + 1].validFrom > now || certs[i + 1].validTo < now) {
      throw new NotAppHostingError(
        `Invalid dates for cert #${i + 1}. Regen Key.`,
        true,
      );
    }
  }
  // Check nonce #2-4
  const OID = filterOID(fromBER(certs[0].raw).result);
  const nonce = new Uint8Array(OID['1.2.840.113635.100.8.2']);
  const clientHashDataOld = crypto.createHash('sha256').update(challenge).digest();
  const clientHashDataNew = crypto.createHash('sha256').update(challenge)
    .update(hostPubKeyHex.slice(4)).digest();
  const calculatedNonceOld = crypto.createHash('sha256').update(authData)
    .update(clientHashDataOld).digest();
  const calculatedNonceNew = crypto.createHash('sha256').update(authData)
    .update(clientHashDataNew).digest();
  // Force test on all bits to prevent timed attacks
  const sameOld = nonce.byteLength === calculatedNonceOld.length
    && calculatedNonceOld.every((b, i) => b === nonce[i]);
  const sameNew = nonce.byteLength === calculatedNonceNew.length
    && calculatedNonceNew.every((b, i) => b === nonce[i]);
  if (!sameOld && !sameNew) {
    logger.warn(`Different nonce: act=${calculatedNonceNew.toString('hex')}, exp=${Buffer.from(nonce).toString('hex')}, k=${hostPubKeyHex}`);
    throw new NotAppHostingError('Nonce from attestation is not correct.');
  } else if (sameOld) {
    logger.error('Old (<1.4.3) app authenticating. Soon DEPRECATED.');
  }
  const pubKey = certs[0].publicKey.export({ format: 'der', type: 'spki' });
  // Get keyId as sha256 of publicKey. Slice removes the DER header.
  const rawPubKey = pubKey.slice(-65);
  // #5
  const keyId = crypto.createHash('sha256').update(rawPubKey).digest();
  logger.debug(
    `PubKey from cert: id=${keyId.toString('hex')}, ${pubKey.toString('hex')}`,
  );
  const {
    rpIdHash,
    signCount,
    credentialId,
    credentialData,
  } = await parseAuthData(authData);
  // Check counter #7
  if (signCount !== 0) {
    const msg = `Sign count (${signCount}) > 0 on key attestation. Regen Key.`;
    logger.warm(msg);
    throw new NotAppHostingError(msg, true);
  }
  // Check credentialId is keyId #9
  let same = credentialId.length === keyId.length
    && credentialId.every((b, i) => b === keyId[i]);
  if (!same) {
    logger.warn(`Different keyId: cert=${keyId}, authData=${credentialId}`);
    throw new NotAppHostingError(
      'KeyId from attestation are not coherent. Regen Key.',
      true,
    );
  }
  // Credential data is pub key from first cert. #1
  same = credentialData.length === rawPubKey.length
    && credentialData.every((b, i) => b === rawPubKey[i]);
  if (!same) {
    logger.warn(`PubKey differ: cert=${rawPubKey}, authData=${credentialData}`);
    throw new NotAppHostingError(
      'Pub Key from attestation are not coherent. Regen Key.',
      true,
    );
  }
  // Check Application identifier #6
  const certAppId = new Uint8Array(OID['1.2.840.113635.100.8.5'][5]);
  const appHash = crypto.createHash('sha256').update(certAppId).digest();
  // Check RP ID.
  same = appHash.length === rpIdHash.length
   && appHash.every((b, i) => b === rpIdHash[i]);
  if (!same) {
    logger.warn(`Different app ID hash: cert=${appHash}, authData=${rpIdHash}`);
    throw new NotAppHostingError('App ID from attestation are not coherent.');
  }
  return {
    appId: new TextDecoder().decode(certAppId),
    keyId: keyId.toString('hex'),
    pubKey,
    receipt,
  };
}

//  Same reference as above.
async function checkSecondaryAttestation(
  challenge,
  hostPubKeyHex,
  attestBuf,
  pubKeyBuf,
  appId,
) {
  const [{ signature, authenticatorData }] = await cbor.decodeAll(attestBuf);
  if (signature === undefined || authenticatorData === undefined) {
    throw new NotAppHostingError('Invalid secondary attestation syntax');
  }
  // Check nonce #1. Because it's signed, it also does #6
  const clientHashDataNew = crypto.createHash('sha256').update(challenge)
    .update(hostPubKeyHex.slice(4)).digest();
  const clientHashDataOld = crypto.createHash('sha256').update(challenge)
    .digest();
  // #2
  const calculatedNonceOld = crypto.createHash('sha256')
    .update(authenticatorData).update(clientHashDataOld).digest();
  const calculatedNonceNew = crypto.createHash('sha256')
    .update(authenticatorData).update(clientHashDataNew).digest();
  // #3
  const verifyOld = crypto.createVerify('SHA256');
  const verifyNew = crypto.createVerify('SHA256');
  const keyObject = crypto.createPublicKey({
    key: pubKeyBuf,
    format: 'der',
    type: 'spki',
  });
  const signOKNew = verifyNew.update(calculatedNonceNew)
    .verify(keyObject, signature);
  const signOKOld = verifyOld.update(calculatedNonceOld)
    .verify(keyObject, signature);
  if (!signOKNew && !signOKOld) {
    logger.warn(`Invalid signature: d=${calculatedNonceNew.toString('hex')}, k=${pubKeyBuf.toString('hex')}, s=${signature.toString('hex')}`);
    throw new NotAppHostingError(`Invalid signature for ${appId}`);
  } else if (signOKOld) {
    logger.error('Old (<1.4.3) app authenticating. Soon DEPRECATED.');
  }
  const {
    rpIdHash,
    signCount,
  } = parseAuthenticatorData(authenticatorData);
  // #4
  const appHash = crypto.createHash('sha256').update(appId).digest();
  const same = appHash.length === rpIdHash.length
    && appHash.every((b, i) => b === rpIdHash[i]);
  if (!same) {
    logger.warn(`Different app ID hash: db=${appHash}, authData=${rpIdHash}`);
    throw new NotAppHostingError(
      'App ID from attestation not coherent with stored one.',
    );
  }
  return { signCount };
}

const forTesting = { trustAnchor, parseAuthData };

export {
  checkAttestationWithKey,
  checkSecondaryAttestation,
  NotAppHostingError,
  XFER_SECRET,
  EXPIRE_HOST_TOKEN_DELAY_MS,
  forTesting,
};
