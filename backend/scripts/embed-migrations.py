#!/usr/bin/env python3
"""Regenerate backend/src/migrations.ts from backend/migrations/*.sql.

Run from the repo root after editing the .sql files:
    python3 backend/scripts/embed-migrations.py
"""
import json
from pathlib import Path

root = Path(__file__).resolve().parent.parent
pg = (root / "migrations" / "0001_pg.sql").read_text()
lite = (root / "migrations" / "0001_sqlite.sql").read_text()
out = """// Migration SQL, embedded so the Vercel serverless bundle always
// includes it. Source of truth: backend/migrations/0001_pg.sql and
// backend/migrations/0001_sqlite.sql — if you edit those files, regenerate
// this file with: python3 backend/scripts/embed-migrations.py.
//
// (Generated — do not hand-edit.)

export const PG_MIGRATION_SQL: string = %s;

export const SQLITE_MIGRATION_SQL: string = %s;
""" % (json.dumps(pg), json.dumps(lite))
(root / "src" / "migrations.ts").write_text(out)
print("wrote backend/src/migrations.ts")
