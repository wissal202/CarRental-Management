-- Run as CARRENTAL_OWNER after 01_create_tables.sql.
-- Business operations use definer-rights packages; callers need EXECUTE only.

CREATE OR REPLACE PACKAGE RENTAL_PKG AUTHID DEFINER AS
  FUNCTION calculate_total(
    p_category_id IN CATEGORIES.category_id%TYPE,
    p_start_date  IN DATE,
    p_end_date    IN DATE
  ) RETURN NUMBER;

  PROCEDURE create_rental(
    p_client_id   IN CLIENTS.client_id%TYPE,
    p_vehicle_id  IN VEHICLES.vehicle_id%TYPE,
    p_start_date  IN DATE,
    p_end_date    IN DATE,
    p_rental_id   OUT RENTALS.rental_id%TYPE
  );

  PROCEDURE return_vehicle(
    p_rental_id IN RENTALS.rental_id%TYPE,
    p_return_date IN DATE DEFAULT TRUNC(SYSDATE)
  );

  PROCEDURE create_contract(
    p_rental_id IN RENTALS.rental_id%TYPE,
    p_contract_number IN CONTRACTS.contract_number%TYPE,
    p_terms_text IN CONTRACTS.terms_text%TYPE,
    p_contract_id OUT CONTRACTS.contract_id%TYPE
  );
END RENTAL_PKG;
/

CREATE OR REPLACE PACKAGE BODY RENTAL_PKG AS
  FUNCTION calculate_total(
    p_category_id IN CATEGORIES.category_id%TYPE,
    p_start_date  IN DATE,
    p_end_date    IN DATE
  ) RETURN NUMBER IS
    l_daily_rate CATEGORIES.daily_rate%TYPE;
    l_days       PLS_INTEGER;
  BEGIN
    IF p_start_date IS NULL OR p_end_date IS NULL OR p_end_date <= p_start_date THEN
      RAISE_APPLICATION_ERROR(-20001, 'Rental end date must be after start date.');
    END IF;
    SELECT daily_rate INTO l_daily_rate FROM CATEGORIES WHERE category_id = p_category_id;
    l_days := TRUNC(p_end_date) - TRUNC(p_start_date);
    RETURN ROUND(l_daily_rate * GREATEST(l_days, 1), 2);
  EXCEPTION
    WHEN NO_DATA_FOUND THEN
      RAISE_APPLICATION_ERROR(-20002, 'Vehicle category was not found.');
  END calculate_total;

  PROCEDURE create_rental(
    p_client_id   IN CLIENTS.client_id%TYPE,
    p_vehicle_id  IN VEHICLES.vehicle_id%TYPE,
    p_start_date  IN DATE,
    p_end_date    IN DATE,
    p_rental_id   OUT RENTALS.rental_id%TYPE
  ) IS
    l_category_id VEHICLES.category_id%TYPE;
    l_status      VEHICLES.status%TYPE;
    l_rate        CATEGORIES.daily_rate%TYPE;
    l_total       RENTALS.total_amount%TYPE;
  BEGIN
    SAVEPOINT cr_rental_create_sp;
    IF p_start_date IS NULL OR p_end_date IS NULL OR p_end_date <= p_start_date THEN
      RAISE_APPLICATION_ERROR(-20001, 'Rental end date must be after start date.');
    END IF;

    -- Lock vehicle row to serialize attempts to rent the same car.
    SELECT v.category_id, v.status, c.daily_rate
      INTO l_category_id, l_status, l_rate
      FROM VEHICLES v JOIN CATEGORIES c ON c.category_id = v.category_id
     WHERE v.vehicle_id = p_vehicle_id
       FOR UPDATE OF v.status;

    IF l_status <> 'AVAILABLE' THEN
      RAISE_APPLICATION_ERROR(-20003, 'Vehicle is not available.');
    END IF;
    l_total := calculate_total(l_category_id, p_start_date, p_end_date);

    INSERT INTO RENTALS (client_id, vehicle_id, start_date, end_date, daily_rate, total_amount, status)
    VALUES (p_client_id, p_vehicle_id, p_start_date, p_end_date, l_rate, l_total, 'ACTIVE')
    RETURNING rental_id INTO p_rental_id;
    UPDATE VEHICLES SET status = 'RENTED' WHERE vehicle_id = p_vehicle_id;
  EXCEPTION
    WHEN NO_DATA_FOUND THEN
      ROLLBACK TO cr_rental_create_sp;
      RAISE_APPLICATION_ERROR(-20004, 'Vehicle was not found.');
    WHEN OTHERS THEN
      ROLLBACK TO cr_rental_create_sp;
      RAISE;
  END create_rental;

  PROCEDURE return_vehicle(
    p_rental_id IN RENTALS.rental_id%TYPE,
    p_return_date IN DATE DEFAULT TRUNC(SYSDATE)
  ) IS
    l_vehicle_id RENTALS.vehicle_id%TYPE;
    l_status RENTALS.status%TYPE;
  BEGIN
    SAVEPOINT cr_rental_return_sp;
    SELECT vehicle_id, status INTO l_vehicle_id, l_status
      FROM RENTALS WHERE rental_id = p_rental_id FOR UPDATE;
    IF l_status <> 'ACTIVE' THEN
      RAISE_APPLICATION_ERROR(-20005, 'Only an active rental can be returned.');
    END IF;
    UPDATE RENTALS SET status = 'COMPLETED', actual_return_date = p_return_date
     WHERE rental_id = p_rental_id;
    UPDATE VEHICLES SET status = 'AVAILABLE' WHERE vehicle_id = l_vehicle_id;
  EXCEPTION
    WHEN NO_DATA_FOUND THEN
      ROLLBACK TO cr_rental_return_sp;
      RAISE_APPLICATION_ERROR(-20006, 'Rental was not found.');
    WHEN OTHERS THEN
      ROLLBACK TO cr_rental_return_sp;
      RAISE;
  END return_vehicle;

  PROCEDURE create_contract(
    p_rental_id IN RENTALS.rental_id%TYPE,
    p_contract_number IN CONTRACTS.contract_number%TYPE,
    p_terms_text IN CONTRACTS.terms_text%TYPE,
    p_contract_id OUT CONTRACTS.contract_id%TYPE
  ) IS
  BEGIN
    INSERT INTO CONTRACTS (rental_id, contract_number, terms_text, status)
    VALUES (p_rental_id, p_contract_number, p_terms_text, 'DRAFT')
    RETURNING contract_id INTO p_contract_id;
  EXCEPTION
    WHEN DUP_VAL_ON_INDEX THEN
      RAISE_APPLICATION_ERROR(-20007, 'A contract already exists for this rental or contract number.');
    WHEN OTHERS THEN
      IF SQLCODE = -2291 THEN
        RAISE_APPLICATION_ERROR(-20008, 'Rental was not found for the contract.');
      END IF;
      RAISE;
  END create_contract;
END RENTAL_PKG;
/

CREATE OR REPLACE PACKAGE PAYMENT_PKG AUTHID DEFINER AS
  FUNCTION balance_due(p_rental_id IN RENTALS.rental_id%TYPE) RETURN NUMBER;
  PROCEDURE record_payment(
    p_rental_id IN RENTALS.rental_id%TYPE,
    p_amount IN PAYMENTS.amount%TYPE,
    p_method IN PAYMENTS.method%TYPE,
    p_reference IN PAYMENTS.reference%TYPE,
    p_payment_id OUT PAYMENTS.payment_id%TYPE
  );
END PAYMENT_PKG;
/

CREATE OR REPLACE PACKAGE BODY PAYMENT_PKG AS
  FUNCTION balance_due(p_rental_id IN RENTALS.rental_id%TYPE) RETURN NUMBER IS
    l_total RENTALS.total_amount%TYPE;
    l_paid NUMBER(12,2);
  BEGIN
    SELECT total_amount INTO l_total FROM RENTALS WHERE rental_id = p_rental_id;
    SELECT NVL(SUM(amount), 0) INTO l_paid FROM PAYMENTS
     WHERE rental_id = p_rental_id AND status = 'COMPLETED';
    RETURN GREATEST(l_total - l_paid, 0);
  EXCEPTION
    WHEN NO_DATA_FOUND THEN
      RAISE_APPLICATION_ERROR(-20010, 'Rental was not found.');
  END balance_due;

  PROCEDURE record_payment(
    p_rental_id IN RENTALS.rental_id%TYPE,
    p_amount IN PAYMENTS.amount%TYPE,
    p_method IN PAYMENTS.method%TYPE,
    p_reference IN PAYMENTS.reference%TYPE,
    p_payment_id OUT PAYMENTS.payment_id%TYPE
  ) IS
    l_balance NUMBER(12,2);
    l_locked_rental_id RENTALS.rental_id%TYPE;
  BEGIN
    IF p_amount IS NULL OR p_amount <= 0 THEN
      RAISE_APPLICATION_ERROR(-20011, 'Payment amount must be greater than zero.');
    END IF;
    IF p_method IS NULL OR p_method NOT IN ('CASH', 'CARD', 'BANK_TRANSFER', 'OTHER') THEN
      RAISE_APPLICATION_ERROR(-20012, 'Unsupported payment method.');
    END IF;

    -- Serialize payment attempts for this rental. The row lock remains held
    -- until the caller commits or rolls back, so the next caller sees the
    -- first caller's committed payment before checking the balance.
    BEGIN
      SELECT rental_id INTO l_locked_rental_id
        FROM RENTALS
       WHERE rental_id = p_rental_id
         FOR UPDATE;
    EXCEPTION
      WHEN NO_DATA_FOUND THEN
        RAISE_APPLICATION_ERROR(-20010, 'Rental ID does not exist.');
    END;

    l_balance := balance_due(p_rental_id);
    IF p_amount > l_balance THEN
      RAISE_APPLICATION_ERROR(-20013,
        'Payment amount exceeds the outstanding rental balance of ' || TO_CHAR(l_balance) || '.');
    END IF;
    INSERT INTO PAYMENTS (rental_id, amount, method, status, reference)
    VALUES (p_rental_id, p_amount, p_method, 'COMPLETED', p_reference)
    RETURNING payment_id INTO p_payment_id;
  END record_payment;
END PAYMENT_PKG;
/
