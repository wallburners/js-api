To run tests, you will need :
* A database (see below for initialization).
* Two local blockchains (on ports 8545 and 8546) with Wallburners contract.
  Easiest way is to go to the eth project and run :
  * npx hardhat node
  * CHAIN_ID=31338 npx hardhat node --port 8546
  * npx hardhat run scripts/dev.js --network localhost
  * npx hardhat run scripts/dev-polygon.js --network dev-polygon
  This will deploy the contracts and write their addresses to /var/share/
  be read during DB init.
* Init DB and contracts with node dev-init.js
* Run the app (node index.js or other variant).
* Test with npm test test/unit test/db test/integration
* The various test folders depend on what is required to run the test:
  unit=nothing, db=a running DB (with schema and data from sql/test-data.sql,
  integration=DB+blockchain+node

If you want to change the template for invoices, please produce a new
fully autonomous html file to put in resources folder. This might
be tricky to have images embedded in the file. For libreoffice the
mantra to use is: soffice --convert-to html:HTML:EmbedImages file.odt
