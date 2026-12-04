"""The field types every model shares, and the per-field error shape.

Every text field is trimmed, and optional text left blank is stored as null.
Each validator raises an error whose message is shown to the user as written.
"""

import re
from datetime import UTC, date, datetime
from typing import Annotated, Any

from fastapi import Path
from pydantic import PlainValidator
from pydantic_core import PydanticCustomError

from backend.db import MAX_INTEGER

NAME_MAX = 200
SHORT_TEXT_MAX = 200
WEBSITE_MAX = 2000
LONG_TEXT_MAX = 5000
# The largest whole number a browser holds exactly (JavaScript's Number.MAX_SAFE_INTEGER),
# so a value always reads back as it was saved. The frontend has the same limit.
MONEY_MAX = 2**53 - 1

# What a missing required field says, when the field isn't sent at all.
REQUIRED_MESSAGES = {
    "name": "Enter a name",
    "value": "Enter a value",
    "description": "Enter a description",
    "stage": "Choose a stage",
    "index": "Choose a place in the column",
    "data": "Choose a set of data",
}


# The default of a PATCH field, for one that isn't sent. Only the fields sent are checked
# and saved, so it's never read.
NOT_SENT: Any = None


class FieldErrors(Exception):
    """Raised by a route for errors it finds itself; answered as a 422 like any other."""

    def __init__(self, errors: dict[str, str]):
        super().__init__(errors)
        self.errors = errors


def field_error(message: str) -> PydanticCustomError:
    return PydanticCustomError("invalid", "{message}", {"message": message})


def _limit(max_length: int) -> str:
    return f"Use {max_length:,} characters or fewer"


def _name(value: Any) -> str:
    if not isinstance(value, str) or not value.strip():
        raise field_error("Enter a name")
    value = value.strip()
    if len(value) > NAME_MAX:
        raise field_error(_limit(NAME_MAX))
    return value


def _optional_text(max_length: int):
    def validate(value: Any) -> str | None:
        if value is None:
            return None
        if not isinstance(value, str):
            raise field_error("Enter text")
        value = value.strip()
        if not value:
            return None
        if len(value) > max_length:
            raise field_error(_limit(max_length))
        return value

    return PlainValidator(validate, json_schema_input_type=str | None)


def _description(value: Any) -> str:
    if not isinstance(value, str) or not value.strip():
        raise field_error("Enter a description")
    value = value.strip()
    if len(value) > LONG_TEXT_MAX:
        raise field_error(_limit(LONG_TEXT_MAX))
    return value


_EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s.]+$")


def _email(value: Any) -> str | None:
    value = _optional_text(SHORT_TEXT_MAX).func(value)
    if value is not None and not _EMAIL.match(value):
        raise field_error("Enter an email address like name@example.com")
    return value


_WEBSITE = re.compile(r"^https?://[^\s/.]+(\.[^\s/.]+)+(/\S*)?$", re.IGNORECASE)


def _website(value: Any) -> str | None:
    value = _optional_text(WEBSITE_MAX).func(value)
    if value is None:
        return None
    if not re.match(r"^https?://", value, re.IGNORECASE):
        value = "https://" + value
    if not _WEBSITE.match(value):
        raise field_error("Enter a website like northwind.com")
    return value


def _whole_number(value: Any, message: str) -> int:
    if isinstance(value, bool):
        raise field_error(message)
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    if not isinstance(value, int):
        raise field_error(message)
    return value


def _money(value: Any) -> int:
    if value is None:
        raise field_error("Enter a value")
    number = _whole_number(value, "Enter a whole number of dollars")
    if number < 0:
        raise field_error("Enter a value of $0 or more")
    if number > MONEY_MAX:
        raise field_error(f"Enter a value of ${MONEY_MAX:,} or less")
    return number


def _probability(value: Any) -> int:
    message = "Enter a whole number from 0 to 100"
    number = _whole_number(value, message)
    if not 0 <= number <= 100:
        raise field_error(message)
    return number


def _optional_date(value: Any) -> date | None:
    if value is None or value == "":
        return None
    if isinstance(value, date) and not isinstance(value, datetime):
        return value
    if isinstance(value, str):
        try:
            return date.fromisoformat(value)
        except ValueError:
            pass
    raise field_error("Enter a date")


def _when(value: Any) -> datetime:
    if isinstance(value, datetime):
        moment = value
    elif isinstance(value, str):
        try:
            moment = datetime.fromisoformat(value)
        except ValueError:
            raise field_error("Enter a date and time") from None
    else:
        raise field_error("Enter a date and time")
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=UTC)
    return moment.astimezone(UTC)


def could_be_an_id(value: int) -> bool:
    """A record's id is a whole number from 1 to the largest the database holds. Any
    other is the id of a record that doesn't exist, without asking the database."""
    return 1 <= value <= MAX_INTEGER


def _optional_id(value: Any) -> int | None:
    if value is None:
        return None
    if isinstance(value, bool) or not isinstance(value, int):
        raise field_error("Choose from the list")
    return value


def one_of(values: tuple[str, ...], message: str):
    def validate(value: Any) -> str:
        if value not in values:
            raise field_error(message)
        return value

    return PlainValidator(validate, json_schema_input_type=str)


Name = Annotated[str, PlainValidator(_name, json_schema_input_type=str)]
ShortText = Annotated[str | None, _optional_text(SHORT_TEXT_MAX)]
LongText = Annotated[str | None, _optional_text(LONG_TEXT_MAX)]
Description = Annotated[str, PlainValidator(_description, json_schema_input_type=str)]
Email = Annotated[str | None, PlainValidator(_email, json_schema_input_type=str | None)]
Website = Annotated[str | None, PlainValidator(_website, json_schema_input_type=str | None)]
Money = Annotated[int, PlainValidator(_money, json_schema_input_type=int)]
Probability = Annotated[int, PlainValidator(_probability, json_schema_input_type=int)]
OptionalDate = Annotated[date | None, PlainValidator(_optional_date, json_schema_input_type=str | None)]
When = Annotated[datetime, PlainValidator(_when, json_schema_input_type=str)]
OptionalId = Annotated[int | None, PlainValidator(_optional_id, json_schema_input_type=int | None)]
# The id in a route's address, such as /api/deals/{deal_id}. One no record can have is
# answered as a 404 (validation_errors in backend/main.py).
RecordId = Annotated[int, Path(ge=1, le=MAX_INTEGER)]
