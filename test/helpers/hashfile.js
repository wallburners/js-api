const { createReadStream } = require('fs');
const { createHash } = require('crypto');

module.exports = async function hashfile(fileName) {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    hash.setEncoding('hex');

    const input = createReadStream(fileName);
    input.on('end', () => {
      hash.end();
      resolve(hash.read());
    });
    input.pipe(hash);
  })
}
