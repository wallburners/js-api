ALTER TABLE asset MODIFY COLUMN type ENUM('default-img','img','video','certificate', 'model3d', 'epub') NOT NULL;
