import { createReadStream } from 'fs';
import { createHash } from 'crypto';

async function hashfile(fileName) {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    hash.setEncoding('hex');

    const input = createReadStream(fileName);
    let result;
    hash.on('readable', () => {
      const res = hash.read();
      if (res === null) {
        resolve(result);
      } else {
        result = res;
      }
    }).on('error', () => {
      reject(new Error(`Problem hashing ${fileName}`));
    });
    input.pipe(hash);
  });
}

export default hashfile;
