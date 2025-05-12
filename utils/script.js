import { ethersEnd } from './ethers.js';
import sql from './db.js';

function scriptEnd() {
  ethersEnd();
  sql.end();
}

// eslint-disable-next-line import/prefer-default-export
export { scriptEnd };
