"""The field types every model shares, and the per-field error shape.

Every text field is trimmed, and optional text left blank is stored as null.
Each validator raises an error whose message is shown to the user as written.
"""

import re
from datetime import UTC, date, datetime
from typing import Annotated, Any

from pydantic import PlainValidator
from pydantic_core import PydanticCustomError

NAME_MAX = 200
SHORT_TEXT_MAX = 200
WEBSITE_MAX = 2000
LONG_TEXT_MAX = 5000

# What a missing required field says, when the field isn't sent at all.
REQUIRED_MESSAGES = {
    "name": "Enter a name",
    "value": "Enter a value",
    "description": "Enter a description",
    "stage": "Choose a stage",
    "index": "Choose a place in the column",
    "data": "Choose a set of data",
}


class FieldErrors(Exception):
    """Raised by a route for errors it finds itself; answered as a 422 like any other."""

    def __init__(self, errors: dict[str, str]):
        super().__init__(errors)
        self.errors = errors


def _error(message: str) -> PydanticCustomError:
    return PydanticCustomError("invalid", message)


def _limit(max_length: int) -> str:
    return f"Use {max_length:,} characters or fewer"


def _name(value: Any) -> str:
    if not isinstance(value, str) or not value.strip():
        raise _error("Enter a name")
    value = value.strip()
    if len(value) > NAME_MAX:
        raise _error(_limit(NAME_MAX))
    return value


def _optional_text(max_length: int):
    def validate(value: Any) -> str | None:
        if value is None:
            return None
        if not isinstance(value, str):
            raise _error("Enter text")
        value = value.strip()
        if not value:
            return None
        if len(value) > max_length:
            raise _error(_limit(max_length))
        return value

    return PlainValidator(validate, json_schema_input_type=str | None)


def _description(value: Any) -> str:
    if not isinstance(value, str) or not value.strip():
        raise _error("Enter a description")
    value = value.strip()
    if len(value) > LONG_TEXT_MAX:
        raise _error(_limit(LONG_TEXT_MAX))
    return value


_EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s.]+$")


def _email(value: Any) -> str | None:
    value = _optional_text(SHORT_TEXT_MAX).func(value)
    if value is not None and not _EMAIL.match(value):
        raise _error("Enter an email address like name@example.com")
    return value


_WEBSITE = re.compile(r"^https?://[^\s/.]+(\.[^\s/.]+)+(/\S*)?$", re.IGNORECASE)


def _website(value: Any) -> str | None:
    value = _optional_text(WEBSITE_MAX).func(value)
    if value is None:
        return None
    if not re.match(r"^https?://", value, re.IGNORECASE):
        value = "https://" + value
    if not _WEBSITE.match(value):
        raise _error("Enter a website like northwind.com")
    return value


def _whole_number(value: Any, message: str) -> int:
    if isinstance(value, bool):
        raise _error(message)
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    if not isinstance(value, int):
        raise _error(message)
    return value


def _money(value: Any) -> int:
    if value is None:
        raise _error("Enter a value")
    number = _whole_number(value, "Enter a whole number of dollars")
    if number < 0:
        raise _error("Enter a value of $0 or more")
    return number


def _probability(value: Any) -> int:
    message = "Enter a whole number from 0 to 100"
    number = _whole_number(value, message)
    if not 0 <= number <= 100:
        raise _error(message)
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
    raise _error("Enter a date")


def _when(value: Any) -> datetime:
    if isinstance(value, datetime):
        moment = value
    elif isinstance(value, str):
        try:
            moment = datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError:
            raise _error("Enter a date and time") from None
    else:
        raise _error("Enter a date and time")
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=UTC)
    return moment.astimezone(UTC)


def _optional_id(value: Any) -> int | None:
    if value is None:
        return None
    if isinstance(value, bool) or not isinstance(value, int):
        raise _error("Choose from the list")
    return value


def one_of(values: tuple[str, ...], message: str):
    def validate(value: Any) -> str:
        if value not in values:
            raise _error(message)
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
