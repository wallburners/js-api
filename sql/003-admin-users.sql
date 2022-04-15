CREATE TABLE admin (
    id INT UNSIGNED NOT NULL PRIMARY KEY,
    email VARCHAR(320) NOT NULL
);
CREATE UNIQUE INDEX admin_email ON admin (email);
INSERT INTO admin (id, email) VALUES (0, 'antoine@wallburners.art');

CREATE TABLE audit (
    admin_id INT UNSIGNED NOT NULL REFERENCES admin (id),
    created DATETIME DEFAULT CURRENT_TIMESTAMP(),
    trail VARCHAR(8192) NOT NULL
);
