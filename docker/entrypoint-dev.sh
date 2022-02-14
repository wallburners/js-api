#!/bin/bash
SOCKET=/run/mysqld/mysqld.sock
/usr/sbin/mysqld --skip-networking --default-time-zone=SYSTEM \
      --socket="${SOCKET}" --wsrep_on=OFF --skip-log-bin \
      --loose-innodb_buffer_pool_load_at_startup=0 &
for i in {30..0}; do
  if echo 'SELECT 1' | mysql --database=mysql &> /dev/null; then
    break
  fi
  sleep 1
done
mysql --protocol=socket -uroot -hlocalhost --socket="${SOCKET}" </code/wallburners/js-api/sql/000-create.sql
mysql --protocol=socket -uroot -hlocalhost --socket="${SOCKET}" </code/wallburners/js-api/sql/test-data.sql
mysql --protocol=socket -uroot -hlocalhost --socket="${SOCKET}" <<EOF
CREATE USER 'wb'@'localhost' IDENTIFIED BY 'wb';
GRANT ALL ON wallburners.* to 'wb'@'localhost';
EOF
mysqladmin shutdown -uroot --socket="${SOCKET}"
/usr/bin/mysqld_safe
