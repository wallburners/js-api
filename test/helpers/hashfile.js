import { createReadStream } from 'fs';
import { createHash } from 'crypto';

async function hashfile(fileName) {
  return new Promise((resolve) => {
    const hash = createHash('sha256');
    hash.setEncoding('hex');

    const input = createReadStream(fileName);
    input.on('end', () => {
      hash.end();
      resolve(hash.read());
    });
    input.pipe(hash);
  });
}

export default hashfile;
