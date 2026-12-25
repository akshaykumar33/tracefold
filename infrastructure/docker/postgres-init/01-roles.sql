-- Login roles are infrastructure, not schema: migrations grant privileges to
-- these roles but never create them or set their passwords.
CREATE ROLE tracefold_app LOGIN PASSWORD 'tracefold_app' NOSUPERUSER NOBYPASSRLS;
CREATE ROLE tracefold_worker LOGIN PASSWORD 'tracefold_worker' NOSUPERUSER NOBYPASSRLS;
CREATE DATABASE tracefold_test OWNER tracefold_owner;
