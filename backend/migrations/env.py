"""Alembic's environment. It's set up in code (alembic_config in backend/db.py), so there's
no alembic.ini: the caller hands over the connection, already in a transaction."""

from alembic import context

config = context.config

if context.is_offline_mode():
    # Renders the migrations as SQL, for the tests to read (test_migrations.py).
    context.configure(url=config.get_main_option("sqlalchemy.url"), literal_binds=True)
else:
    context.configure(connection=config.attributes["connection"])

with context.begin_transaction():
    context.run_migrations()
