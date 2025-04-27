import { web3End } from './web3.js';
import sql from './db.js';

function scriptEnd() {
  web3End();
  sql.end();
}

// eslint-disable-next-line import/prefer-default-export
export { scriptEnd };
