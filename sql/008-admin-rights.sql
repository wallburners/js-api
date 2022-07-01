CREATE TABLE admin_rights (
    admin_id INT UNSIGNED NOT NULL,
    dns VARCHAR(32) NOT NULL,
    PRIMARY KEY (admin_id, dns)
);
