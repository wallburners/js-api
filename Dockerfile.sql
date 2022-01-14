# MariaDB image
FROM mariadb:latest
# Install the packages
COPY "sql/0*.sql" /docker-entrypoint-initdb.d/
RUN echo "CREATE USER 'wb'@'%' IDENTIFIED BY 'wb'; GRANT ALL ON wallburners.* to 'wb'@'%';" > /docker-entrypoint-initdb.d/999-create-user.sql
ENV MARIADB_ALLOW_EMPTY_ROOT_PASSWORD=yes
