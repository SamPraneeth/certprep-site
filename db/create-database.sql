-- Creates the certprep database and its user. Type or paste these lines at the mysql> prompt
-- (see step 4 in the README), with your own password in place of CHANGE_ME.
-- Don't save your password in this file: it is tracked by Git.
-- The API creates the tables (Flyway migrations) and loads the questions itself when it starts.
CREATE DATABASE IF NOT EXISTS certprep CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE USER IF NOT EXISTS 'certprep'@'localhost' IDENTIFIED BY 'CHANGE_ME';
GRANT ALL PRIVILEGES ON certprep.* TO 'certprep'@'localhost';
