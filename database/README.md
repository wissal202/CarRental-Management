# Oracle Database scripts

Target: Oracle Database 21c XE. The scripts target a local PDB (commonly `XEPDB1`) and have **not** been executed. They contain no real passwords and do not connect to a database. Run them only after selecting the intended PDB and checking the active SQL Developer connection.

## Exact execution order and accounts

Use **SQL*Plus or SQLcl** to run `00_create_users.sql`: it uses the SQL*Plus `ACCEPT ... HIDE` command to collect passwords, and compatibility of that command with SQL Developer's F5 Script Runner is not assumed. Run the remaining scripts in SQL Developer using **Run Script (F5)**. Do not run these as a university-schema owner. `00_create_users.sql` creates new users and roles in the PDB where the DBA is connected; make sure the names do not already exist there.

1. **`00_create_users.sql` — DBA account** (for example, the local PDB `SYSTEM` account). Enter four local passwords at the hidden prompts. This creates `CARRENTAL_OWNER`, `CARRENTAL_APP`, `CARRENTAL_READ`, `CARRENTAL_AUDIT`, their roles, and role memberships. The three operational roles initially have no object grants. `CARRENTAL_PRIV_DEMO_ROLE` is not assigned to any user.
2. **Reconnect as `CARRENTAL_OWNER`; run `01_create_tables.sql`.** Creates the seven tables and indexes.
3. **As `CARRENTAL_OWNER`; run `02_packages.sql`.** Creates `RENTAL_PKG` and `PAYMENT_PKG`.
4. **As `CARRENTAL_OWNER`; run `03_audit_triggers.sql`.** Creates six audit triggers.
5. **As `CARRENTAL_OWNER`; run `04_sample_data.sql`.** Adds demo rows and commits them. Run once on an empty schema.
6. **As `CARRENTAL_OWNER`; run `05_grants.sql`.** Grants object and package permissions to the roles already assigned by the DBA in step 1. No role membership grant is attempted here.
7. **As `CARRENTAL_OWNER`; run `06_revoke_examples.sql`.** Temporarily grants `SELECT` on `CATEGORIES` to the unassigned demo role, then revokes it. This demonstrates both statements and leaves all operational role privileges unchanged.

The owner packages do not commit. The backend/caller must commit a successful operation or roll it back. In particular, the rental row lock used by `PAYMENT_PKG.record_payment` stays held until the caller ends the transaction. `RENTAL_PKG` uses savepoints named `cr_rental_create_sp` and `cr_rental_return_sp`; reserve these names and do not reuse them in caller-managed transactions.

## Model and integrity

- `CATEGORIES` 1-to-many `VEHICLES`.
- `CLIENTS` 1-to-many `RENTALS`; `VEHICLES` 1-to-many `RENTALS`.
- `RENTALS` 1-to-0/1 `CONTRACTS`; `RENTALS` 1-to-many `PAYMENTS`.
- `AUDIT_LOG` has no FK to business rows because `record_id` can identify rows in six different tables.
- Identity columns generate IDs. Constraints enforce unique identifiers, valid status/method values, positive rates/amounts, and rental date order.
- `RENTAL_PKG.create_rental` locks the vehicle, requires `AVAILABLE`, inserts the rental, and changes the vehicle to `RENTED`. `return_vehicle` completes the rental and marks the vehicle `AVAILABLE` in the same transaction.
- `PAYMENT_PKG.record_payment` locks the rental row before reading the balance. Concurrent payments for the same rental serialize; an invalid rental ID or payment above the remaining balance raises an application error.
- The starter model permits one active rental at a time per vehicle. It does not schedule future overlapping reservations.
- Audit triggers record selected OLD/NEW identifiers, statuses, rates, amounts, dates, and customer/vehicle descriptors. They intentionally omit long contract text.

## Privilege design

- `CARRENTAL_OWNER` owns objects and has DDL privileges for project development.
- `CARRENTAL_APP` can manage client data and vehicle details; it can read business data and execute rental/payment packages. It has no direct DML on rentals, contracts, or payments.
- Vehicle INSERT and UPDATE permissions are column-level and exclude `VEHICLES.STATUS`. A new vehicle therefore uses the table default `AVAILABLE`; status transitions happen in the definer-rights rental package.
- `CARRENTAL_READ` has read-only access to business tables.
- `CARRENTAL_AUDIT` has read-only access to `AUDIT_LOG`.
- The DBA grants role membership in step 1. The object owner grants table/package privileges to roles in step 6. The owner runs the isolated GRANT/REVOKE demonstration in step 7.

## Verification queries

Run owner-object checks while connected as `CARRENTAL_OWNER`:

```sql
-- Expected: all seven tables.
SELECT table_name
FROM user_tables
WHERE table_name IN ('CLIENTS','CATEGORIES','VEHICLES','RENTALS','CONTRACTS','PAYMENTS','AUDIT_LOG')
ORDER BY table_name;

-- Primary/unique/check/foreign-key constraints and referenced parent constraint.
SELECT c.table_name, c.constraint_name, c.constraint_type, c.status,
       p.table_name AS referenced_table
FROM user_constraints c
LEFT JOIN user_constraints p ON p.constraint_name = c.r_constraint_name
WHERE c.table_name IN ('CLIENTS','CATEGORIES','VEHICLES','RENTALS','CONTRACTS','PAYMENTS','AUDIT_LOG')
ORDER BY c.table_name, c.constraint_type, c.constraint_name;

-- Expected: both package specs/bodies are VALID; six audit triggers are VALID.
SELECT object_name, object_type, status
FROM user_objects
WHERE object_name IN ('RENTAL_PKG','PAYMENT_PKG','TRG_CLIENTS_AUDIT','TRG_CATEGORIES_AUDIT',
  'TRG_VEHICLES_AUDIT','TRG_RENTALS_AUDIT','TRG_CONTRACTS_AUDIT','TRG_PAYMENTS_AUDIT')
ORDER BY object_name, object_type;

-- Expected: no rows for these package/trigger names.
SELECT name, type, line, position, text
FROM user_errors
WHERE name IN ('RENTAL_PKG','PAYMENT_PKG','TRG_CLIENTS_AUDIT','TRG_CATEGORIES_AUDIT',
  'TRG_VEHICLES_AUDIT','TRG_RENTALS_AUDIT','TRG_CONTRACTS_AUDIT','TRG_PAYMENTS_AUDIT')
ORDER BY name, sequence;

-- Object grants made by CARRENTAL_OWNER to roles.
SELECT grantee, table_name, privilege
FROM user_tab_privs_made
WHERE grantee IN ('CARRENTAL_APP_ROLE','CARRENTAL_READ_ROLE','CARRENTAL_AUDIT_ROLE')
ORDER BY grantee, table_name, privilege;

-- Column grants for the app. STATUS must not appear.
SELECT grantee, table_name, column_name, privilege
FROM user_col_privs_made
WHERE grantee = 'CARRENTAL_APP_ROLE' AND table_name = 'VEHICLES'
ORDER BY privilege, column_name;
```

Run role membership checks as a DBA in the same PDB:

```sql
SELECT grantee, granted_role
FROM dba_role_privs
WHERE grantee IN ('CARRENTAL_APP','CARRENTAL_READ','CARRENTAL_AUDIT')
ORDER BY grantee, granted_role;

-- Must return no rows after 06_revoke_examples.sql.
SELECT grantee, owner, table_name, privilege
FROM dba_tab_privs
WHERE grantee = 'CARRENTAL_PRIV_DEMO_ROLE';
```

As `CARRENTAL_APP`, check effective roles and received permissions:

```sql
SELECT granted_role FROM user_role_privs ORDER BY granted_role;

-- Must return no direct table-level UPDATE grant for VEHICLES and no STATUS column grant.
SELECT owner, table_name, privilege
FROM all_tab_privs_recd
WHERE owner = 'CARRENTAL_OWNER' AND table_name = 'VEHICLES';
SELECT table_name, column_name, privilege
FROM all_col_privs_recd
WHERE owner = 'CARRENTAL_OWNER' AND table_name = 'VEHICLES'
ORDER BY privilege, column_name;
```

The app is expected to have table-level `SELECT` on `VEHICLES` and column-level `INSERT`/`UPDATE` on vehicle detail columns only. It must not have `STATUS` in the column-grant results. Oracle XE may require DBA catalog-view access for the DBA verification queries; use the stated account when those views are unavailable to the owner.
