-- Run as CARRENTAL_OWNER after 02_packages.sql.
-- Audit each row change. Details capture selected OLD/NEW business values;
-- long free-text fields (for example contract terms) are intentionally omitted.

CREATE OR REPLACE TRIGGER trg_clients_audit
AFTER INSERT OR UPDATE OR DELETE ON CLIENTS FOR EACH ROW
BEGIN
  IF INSERTING THEN
    INSERT INTO AUDIT_LOG (table_name, record_id, action, changed_by, details)
    VALUES ('CLIENTS', :NEW.client_id, 'INSERT', SYS_CONTEXT('USERENV','SESSION_USER'),
      'NEW name=' || :NEW.first_name || ' ' || :NEW.last_name || '; email=' || :NEW.email || '; license=' || :NEW.license_number);
  ELSIF UPDATING THEN
    INSERT INTO AUDIT_LOG (table_name, record_id, action, changed_by, details)
    VALUES ('CLIENTS', :NEW.client_id, 'UPDATE', SYS_CONTEXT('USERENV','SESSION_USER'),
      'OLD name=' || :OLD.first_name || ' ' || :OLD.last_name || '; email=' || :OLD.email || '; license=' || :OLD.license_number ||
      ' | NEW name=' || :NEW.first_name || ' ' || :NEW.last_name || '; email=' || :NEW.email || '; license=' || :NEW.license_number);
  ELSE
    INSERT INTO AUDIT_LOG (table_name, record_id, action, changed_by, details)
    VALUES ('CLIENTS', :OLD.client_id, 'DELETE', SYS_CONTEXT('USERENV','SESSION_USER'),
      'OLD name=' || :OLD.first_name || ' ' || :OLD.last_name || '; email=' || :OLD.email || '; license=' || :OLD.license_number);
  END IF;
END;
/

CREATE OR REPLACE TRIGGER trg_categories_audit
AFTER INSERT OR UPDATE OR DELETE ON CATEGORIES FOR EACH ROW
BEGIN
  IF INSERTING THEN
    INSERT INTO AUDIT_LOG (table_name, record_id, action, changed_by, details)
    VALUES ('CATEGORIES', :NEW.category_id, 'INSERT', SYS_CONTEXT('USERENV','SESSION_USER'),
      'NEW name=' || :NEW.category_name || '; daily_rate=' || TO_CHAR(:NEW.daily_rate));
  ELSIF UPDATING THEN
    INSERT INTO AUDIT_LOG (table_name, record_id, action, changed_by, details)
    VALUES ('CATEGORIES', :NEW.category_id, 'UPDATE', SYS_CONTEXT('USERENV','SESSION_USER'),
      'OLD name=' || :OLD.category_name || '; daily_rate=' || TO_CHAR(:OLD.daily_rate) ||
      ' | NEW name=' || :NEW.category_name || '; daily_rate=' || TO_CHAR(:NEW.daily_rate));
  ELSE
    INSERT INTO AUDIT_LOG (table_name, record_id, action, changed_by, details)
    VALUES ('CATEGORIES', :OLD.category_id, 'DELETE', SYS_CONTEXT('USERENV','SESSION_USER'),
      'OLD name=' || :OLD.category_name || '; daily_rate=' || TO_CHAR(:OLD.daily_rate));
  END IF;
END;
/

CREATE OR REPLACE TRIGGER trg_vehicles_audit
AFTER INSERT OR UPDATE OR DELETE ON VEHICLES FOR EACH ROW
BEGIN
  IF INSERTING THEN
    INSERT INTO AUDIT_LOG (table_name, record_id, action, changed_by, details)
    VALUES ('VEHICLES', :NEW.vehicle_id, 'INSERT', SYS_CONTEXT('USERENV','SESSION_USER'),
      'NEW registration=' || :NEW.registration_number || '; vehicle=' || :NEW.brand || ' ' || :NEW.model ||
      '; category_id=' || :NEW.category_id || '; status=' || :NEW.status);
  ELSIF UPDATING THEN
    INSERT INTO AUDIT_LOG (table_name, record_id, action, changed_by, details)
    VALUES ('VEHICLES', :NEW.vehicle_id, 'UPDATE', SYS_CONTEXT('USERENV','SESSION_USER'),
      'OLD registration=' || :OLD.registration_number || '; vehicle=' || :OLD.brand || ' ' || :OLD.model ||
      '; category_id=' || :OLD.category_id || '; status=' || :OLD.status ||
      ' | NEW registration=' || :NEW.registration_number || '; vehicle=' || :NEW.brand || ' ' || :NEW.model ||
      '; category_id=' || :NEW.category_id || '; status=' || :NEW.status);
  ELSE
    INSERT INTO AUDIT_LOG (table_name, record_id, action, changed_by, details)
    VALUES ('VEHICLES', :OLD.vehicle_id, 'DELETE', SYS_CONTEXT('USERENV','SESSION_USER'),
      'OLD registration=' || :OLD.registration_number || '; vehicle=' || :OLD.brand || ' ' || :OLD.model ||
      '; category_id=' || :OLD.category_id || '; status=' || :OLD.status);
  END IF;
END;
/

CREATE OR REPLACE TRIGGER trg_rentals_audit
AFTER INSERT OR UPDATE OR DELETE ON RENTALS FOR EACH ROW
BEGIN
  IF INSERTING THEN
    INSERT INTO AUDIT_LOG (table_name, record_id, action, changed_by, details)
    VALUES ('RENTALS', :NEW.rental_id, 'INSERT', SYS_CONTEXT('USERENV','SESSION_USER'),
      'NEW client_id=' || :NEW.client_id || '; vehicle_id=' || :NEW.vehicle_id ||
      '; dates=' || TO_CHAR(:NEW.start_date, 'YYYY-MM-DD') || ' to ' || TO_CHAR(:NEW.end_date, 'YYYY-MM-DD') ||
      '; total=' || TO_CHAR(:NEW.total_amount) || '; status=' || :NEW.status);
  ELSIF UPDATING THEN
    INSERT INTO AUDIT_LOG (table_name, record_id, action, changed_by, details)
    VALUES ('RENTALS', :NEW.rental_id, 'UPDATE', SYS_CONTEXT('USERENV','SESSION_USER'),
      'OLD status=' || :OLD.status || '; return=' || NVL(TO_CHAR(:OLD.actual_return_date, 'YYYY-MM-DD'), '<NULL>') ||
      ' | NEW status=' || :NEW.status || '; return=' || NVL(TO_CHAR(:NEW.actual_return_date, 'YYYY-MM-DD'), '<NULL>'));
  ELSE
    INSERT INTO AUDIT_LOG (table_name, record_id, action, changed_by, details)
    VALUES ('RENTALS', :OLD.rental_id, 'DELETE', SYS_CONTEXT('USERENV','SESSION_USER'),
      'OLD client_id=' || :OLD.client_id || '; vehicle_id=' || :OLD.vehicle_id ||
      '; status=' || :OLD.status || '; total=' || TO_CHAR(:OLD.total_amount));
  END IF;
END;
/

CREATE OR REPLACE TRIGGER trg_contracts_audit
AFTER INSERT OR UPDATE OR DELETE ON CONTRACTS FOR EACH ROW
BEGIN
  IF INSERTING THEN
    INSERT INTO AUDIT_LOG (table_name, record_id, action, changed_by, details)
    VALUES ('CONTRACTS', :NEW.contract_id, 'INSERT', SYS_CONTEXT('USERENV','SESSION_USER'),
      'NEW rental_id=' || :NEW.rental_id || '; number=' || :NEW.contract_number || '; status=' || :NEW.status);
  ELSIF UPDATING THEN
    INSERT INTO AUDIT_LOG (table_name, record_id, action, changed_by, details)
    VALUES ('CONTRACTS', :NEW.contract_id, 'UPDATE', SYS_CONTEXT('USERENV','SESSION_USER'),
      'OLD number=' || :OLD.contract_number || '; status=' || :OLD.status ||
      ' | NEW number=' || :NEW.contract_number || '; status=' || :NEW.status);
  ELSE
    INSERT INTO AUDIT_LOG (table_name, record_id, action, changed_by, details)
    VALUES ('CONTRACTS', :OLD.contract_id, 'DELETE', SYS_CONTEXT('USERENV','SESSION_USER'),
      'OLD rental_id=' || :OLD.rental_id || '; number=' || :OLD.contract_number || '; status=' || :OLD.status);
  END IF;
END;
/

CREATE OR REPLACE TRIGGER trg_payments_audit
AFTER INSERT OR UPDATE OR DELETE ON PAYMENTS FOR EACH ROW
BEGIN
  IF INSERTING THEN
    INSERT INTO AUDIT_LOG (table_name, record_id, action, changed_by, details)
    VALUES ('PAYMENTS', :NEW.payment_id, 'INSERT', SYS_CONTEXT('USERENV','SESSION_USER'),
      'NEW rental_id=' || :NEW.rental_id || '; amount=' || TO_CHAR(:NEW.amount) ||
      '; method=' || :NEW.method || '; status=' || :NEW.status);
  ELSIF UPDATING THEN
    INSERT INTO AUDIT_LOG (table_name, record_id, action, changed_by, details)
    VALUES ('PAYMENTS', :NEW.payment_id, 'UPDATE', SYS_CONTEXT('USERENV','SESSION_USER'),
      'OLD amount=' || TO_CHAR(:OLD.amount) || '; method=' || :OLD.method || '; status=' || :OLD.status ||
      ' | NEW amount=' || TO_CHAR(:NEW.amount) || '; method=' || :NEW.method || '; status=' || :NEW.status);
  ELSE
    INSERT INTO AUDIT_LOG (table_name, record_id, action, changed_by, details)
    VALUES ('PAYMENTS', :OLD.payment_id, 'DELETE', SYS_CONTEXT('USERENV','SESSION_USER'),
      'OLD rental_id=' || :OLD.rental_id || '; amount=' || TO_CHAR(:OLD.amount) ||
      '; method=' || :OLD.method || '; status=' || :OLD.status);
  END IF;
END;
/
