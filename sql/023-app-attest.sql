CREATE TABLE app_attest (
    key_id BINARY(32) PRIMARY KEY COMMENT 'SHA256 of pub key',
    pub_key_der BINARY(91) NOT NULL,
    receipt VARBINARY(5000) NOT NULL COMMENT 'Seems to be in the 3700 bytes',
    app_id VARCHAR(256) NOT NULL,
    last_sign_count INT UNSIGNED NOT NULL DEFAULT 0,
    created DATETIME DEFAULT CURRENT_TIMESTAMP(),
    last_use DATETIME DEFAULT CURRENT_TIMESTAMP());
