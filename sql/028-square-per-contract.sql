ALTER TABLE contract ADD COLUMN location_id VARCHAR(20);
ALTER TABLE contract ADD COLUMN application_id VARCHAR(40);
ALTER TABLE contract ADD COLUMN  access_token  VARCHAR(80);
UPDATE contract SET location_id='LNCZ2XZHZA8P3';
UPDATE contract SET application_id='sandbox-sq0idb-7fbsISIRXEZ84_cEOiBXzg';
UPDATE contract set access_token='EAAAEP7kpJC93IVFV0AZQ4jm2jQfL-YMrjuFs7uEdzNaPs2tgTmGfMy72StVss2o';
UPDATE contract SET location_id='LA1CP5GRVZHAG' WHERE id=6;
UPDATE contract SET application_id='sandbox-sq0idb-IMiP9KOlfiBIq_ePyu_H9g' WHERE id=6;
UPDATE contract SET access_token='EAAAl25-IBfQ0qli8UkUDAQpuoDKhsAbEHdlY8SCaIj0cYoaCn5RWOsuVe_rhM0v' WHERE id=6;
