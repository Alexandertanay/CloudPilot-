
import sqlite3
from pathlib import Path

# Database location: backend/cloudpilot.db
BASE_DIR = Path(__file__).resolve().parent.parent
DATABASE_PATH = BASE_DIR / "cloudpilot.db"


def get_connection():
    connection = sqlite3.connect(DATABASE_PATH)
    connection.row_factory = sqlite3.Row
    return connection


def init_db():
    """Create the database and required tables if they do not exist."""

    connection = get_connection()

    try:
        connection.execute("""
            CREATE TABLE IF NOT EXISTS recommendation_decisions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                recommendation_id TEXT NOT NULL,
                resource_id TEXT NOT NULL,
                resource_type TEXT NOT NULL,
                recommendation_title TEXT NOT NULL,
                decision TEXT NOT NULL
                    CHECK (decision IN ('approved', 'rejected')),
                reason TEXT,
                decided_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
        """)

        connection.commit()

    finally:
        connection.close()


def save_decision(
    recommendation_id,
    resource_id,
    resource_type,
    recommendation_title,
    decision,
    reason=None
):
    """Save an approval or rejection decision."""

    connection = get_connection()

    try:
        cursor = connection.execute(
            """
            INSERT INTO recommendation_decisions (
                recommendation_id,
                resource_id,
                resource_type,
                recommendation_title,
                decision,
                reason
            )
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (
                recommendation_id,
                resource_id,
                resource_type,
                recommendation_title,
                decision,
                reason
            )
        )

        connection.commit()

        return cursor.lastrowid

    finally:
        connection.close()


def get_decision_history():
    """Return all recommendation decisions, newest first."""

    connection = get_connection()

    try:
        rows = connection.execute(
            """
            SELECT *
            FROM recommendation_decisions
            ORDER BY decided_at DESC, id DESC
            """
        ).fetchall()

        return [dict(row) for row in rows]

    finally:
        connection.close()

