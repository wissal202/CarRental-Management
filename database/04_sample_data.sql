-- Run as CARRENTAL_OWNER after tables, packages, and triggers are installed.
-- Safe to run once on an empty schema; the records are realistic demo fixtures.

INSERT INTO CATEGORIES (category_name, description, daily_rate)
VALUES ('Economy', 'Compact vehicles for city travel', 35.00);
INSERT INTO CATEGORIES (category_name, description, daily_rate)
VALUES ('SUV', 'Spacious sport utility vehicles', 75.00);
INSERT INTO CATEGORIES (category_name, description, daily_rate)
VALUES ('Premium', 'Comfort and premium features', 110.00);

INSERT INTO CLIENTS (first_name, last_name, email, phone, license_number)
VALUES ('Amine', 'El Mansouri', 'amine.elmansouri@example.test', '+212600111222', 'MA-DEMO-1001');
INSERT INTO CLIENTS (first_name, last_name, email, phone, license_number)
VALUES ('Salma', 'Bennani', 'salma.bennani@example.test', '+212600333444', 'MA-DEMO-1002');

INSERT INTO VEHICLES (category_id, registration_number, brand, model, model_year, color, image_url, status)
SELECT category_id, 'DEMO-EC-01', 'Dacia', 'Sandero', 2023, 'White', '/images/vehicles/sandero.jpg', 'AVAILABLE'
  FROM CATEGORIES WHERE category_name = 'Economy';
INSERT INTO VEHICLES (category_id, registration_number, brand, model, model_year, color, image_url, status)
SELECT category_id, 'DEMO-SUV-01', 'Dacia', 'Duster', 2024, 'Grey', '/images/vehicles/duster.jpg', 'AVAILABLE'
  FROM CATEGORIES WHERE category_name = 'SUV';

COMMIT;
