#!/usr/bin/env python3
"""Creates the SQLite database this recipe queries, beside the pipe that reads it. Standard library only."""
import os
import sqlite3

PATH = "pipes/join-customers/crm.db"
if os.path.exists(PATH):
    os.remove(PATH)
db = sqlite3.connect(PATH)
db.executescript("""
CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT NOT NULL, segment TEXT NOT NULL, active INTEGER NOT NULL);
INSERT INTO customers VALUES
  (1, 'Ada Lovelace', 'enterprise', 1),
  (2, 'Bo Li', 'startup', 1),
  (3, 'Grace Hopper', 'enterprise', 0),
  (4, 'Linus', 'startup', 1);
""")
db.commit()
db.close()
print(PATH + ": 4 customers")
