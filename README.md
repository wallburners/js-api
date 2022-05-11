To run tests, you will need :
* A database (see below for initialization).
* A local blockchain with Wallburners contract. Easiest way is to go to the eth
  project and run : truffle develop and migrate once you get the truffle prompt.
  This will deploy the contracts and write their addresses to /var/share/
  be read during DB init.
* Init DB with node dev-initdb.js
* Run the app (node index.js or other variant).
* Test with npm test test/unit test/db test/integration
* The various test folders depend on what is required to run the test:
  unit=nothing, db=a running DB (with schema and data from sql/test-data.sql,
  integration=DB+truffle+node

If you want to change the template for invoices, please produce a new
fully autonomous html file to put in resources folder. This might
be tricky to have images embedded in the file. For libreoffice the
mantra to use is: soffice --convert-to html:HTML:EmbedImages file.odt

Exchange rates from Binance can be retrieved at:
https://www.binance.com/api/v3/klines?symbol=ETHEUR&interval=1d&startTime=1640991600000
Doc at: https://binance-docs.github.io/apidocs/spot/en/#kline-candlestick-data
