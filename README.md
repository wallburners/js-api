To run tests, you will need :
* A database (see sql folders to create and load)
* A local blockchain with Wallburners contract. Easiest way is to go to the eth
  project and run : truffle develop and migrate once you get the truffle prompt.
  This will deploy the contract and write its address to /var/share/wb.addr to
  be read by node config.
* Run the app (node index.js or other variant).
* Test with npm test test/unit test/db test/integration
* The various test folders depend on what is required to run the test:
  unit=nothing, db=a running DB, integration=DB+truffle+node

If you want to change the template for invoices, please produce a new
fully autonomous html file to put in resources folder. This might
be tricky to have images embedded in the file. For libreoffice the
mantra to use is: soffice --convert-to html:HTML:EmbedImages file.odt
