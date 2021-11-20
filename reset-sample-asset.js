const { execSync } = require('child_process');

const sql = require('./utils/db');
const config = require('./config');
const { banksyBurn } = require('./test/helpers/data');

sql.query('UPDATE burn SET public_key=NULL WHERE edition_id=1').then(() => {
  const dir = config.asset.folder;
  execSync(`cp ${dir}/balloon.jpg ${dir}/${banksyBurn}.jpg`);
  sql.end();
});
