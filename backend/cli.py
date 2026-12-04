"""`npm run seed` and `npm run clear`.

    uv run python -m backend.cli seed    replaces all the data with fresh sample data
    uv run python -m backend.cli clear   deletes all the data, to start empty

Each says what it will do and asks for `yes`. Any other answer changes nothing.
The whole replacement is one transaction, so it works while the app is running.
Both work on the local file only, never on the team's data, whatever the environment
says (RUN-5, RUN-7). Clearing deletes the people too: the local user comes back at the
next sign-in.
"""

import argparse
import sys
from datetime import date

from backend import sample_data, settings
from backend.db import make_engine, upgrade, writing

WHAT_IT_DOES = {
    "seed": "This replaces all of Accountable's data with fresh sample data.\n"
    "Everything in it now, including your own records, will be deleted.",
    "clear": "This deletes all of Accountable's data, so you can start empty.\n"
    "Everything in it now, including the sample data, will be deleted.",
}
DONE = {
    "seed": "Done. The sample data is loaded. Refresh the browser to see it.",
    "clear": "Done. All the data is deleted. Refresh the browser to see it.",
}


def run(command: str) -> int:
    path = settings.db_path()
    print(WHAT_IT_DOES[command])
    print(f"Database: {path}")
    try:
        answer = input("Type yes to go ahead: ")
    except EOFError:
        answer = ""
    if answer.strip().lower() != "yes":
        print("Cancelled. Nothing was changed.")
        return 0

    path.parent.mkdir(parents=True, exist_ok=True)
    engine = make_engine(path)
    try:
        upgrade(engine)
        with writing(engine) as conn:
            sample_data.clear_all(conn)
            if command == "seed":
                sample_data.load_sample(conn, date.today())
    finally:
        engine.dispose()
    print(DONE[command])
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="backend.cli", description="Reset or clear Accountable's data.")
    parser.add_argument("command", choices=["seed", "clear"])
    args = parser.parse_args(argv)
    return run(args.command)


if __name__ == "__main__":
    sys.exit(main())
