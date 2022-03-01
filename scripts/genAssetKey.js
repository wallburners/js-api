import crypto from 'crypto';

const ecdh = crypto.createECDH('prime256v1');
ecdh.generateKeys();
console.log(ecdh.getPrivateKey('hex'));
