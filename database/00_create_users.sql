-- Run as a DBA while connected to the intended Oracle 21c XE PDB (often XEPDB1).
-- This script creates only the new CarRental users and roles. It does not alter
-- existing university schemas. Run this script using SQL*Plus or SQLcl because it uses ACCEPT password prompts.
SET DEFINE ON

ACCEPT owner_password CHAR PROMPT 'Password for CARRENTAL_OWNER: ' HIDE
ACCEPT app_password CHAR PROMPT 'Password for CARRENTAL_APP: ' HIDE
ACCEPT read_password CHAR PROMPT 'Password for CARRENTAL_READ: ' HIDE
ACCEPT audit_password CHAR PROMPT 'Password for CARRENTAL_AUDIT: ' HIDE

-- CARRENTAL_OWNER owns schema objects and needs object-creation privileges
-- while the remaining scripts are installed.
CREATE USER CARRENTAL_OWNER IDENTIFIED BY "&owner_password"
  DEFAULT TABLESPACE USERS QUOTA 100M ON USERS;
GRANT CREATE SESSION, CREATE TABLE, CREATE SEQUENCE, CREATE PROCEDURE,
      CREATE TRIGGER, CREATE VIEW TO CARRENTAL_OWNER;

-- Three limited application/reporting accounts. They receive no system privileges.
CREATE USER CARRENTAL_APP IDENTIFIED BY "&app_password"
  DEFAULT TABLESPACE USERS QUOTA 10M ON USERS;
CREATE USER CARRENTAL_READ IDENTIFIED BY "&read_password"
  DEFAULT TABLESPACE USERS QUOTA 0 ON USERS;
CREATE USER CARRENTAL_AUDIT IDENTIFIED BY "&audit_password"
  DEFAULT TABLESPACE USERS QUOTA 0 ON USERS;

GRANT CREATE SESSION TO CARRENTAL_APP, CARRENTAL_READ, CARRENTAL_AUDIT;

CREATE ROLE CARRENTAL_APP_ROLE;
CREATE ROLE CARRENTAL_READ_ROLE;
CREATE ROLE CARRENTAL_AUDIT_ROLE;
-- This role is deliberately not granted to any login. It is used only by the
-- safe GRANT/REVOKE demonstration in 06_revoke_examples.sql.
CREATE ROLE CARRENTAL_PRIV_DEMO_ROLE;

-- Role membership is granted here by the DBA who created the roles. The roles
-- have no object privileges until CARRENTAL_OWNER runs 05_grants.sql.
GRANT CARRENTAL_APP_ROLE TO CARRENTAL_APP;
GRANT CARRENTAL_READ_ROLE TO CARRENTAL_READ;
GRANT CARRENTAL_AUDIT_ROLE TO CARRENTAL_AUDIT;

UNDEFINE owner_password
UNDEFINE app_password
UNDEFINE read_password
UNDEFINE audit_password

PROMPT Created CARRENTAL_OWNER and three restricted users/roles.
