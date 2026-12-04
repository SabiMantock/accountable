"""Sample data, the large set for the speed tests, and clearing everything, people included.

The seed and clear commands, startup and the test reset route all use these
three functions. Sample data comes from a fixed seed and is dated from `today`,
so the same day always gives the same data and it always looks current.
"""

import random
from dataclasses import dataclass, field
from datetime import UTC, date, datetime, time, timedelta
from itertools import pairwise

from sqlalchemy import Connection, delete, insert

from backend.crm.stages import CLOSED_STAGES, STAGE_ORDER, USUAL_PROBABILITY
from backend.crm.tables import (
    ALL_TABLES,
    activities,
    contact_events,
    contacts,
    deals,
    organizations,
    stage_changes,
    users,
)
from backend.db import add_row

SEED = 2026
OPEN_PATH = ["new", "qualified", "proposal", "negotiation"]

# Made-up teammates, who added and last changed the sample records. They have no sign-in,
# so nobody can sign in as them.
TEAMMATES = [
    ("Jordan Ellis", "jordan.ellis@team.example"),
    ("Nina Castro", "nina.castro@team.example"),
    ("Theo Marchetti", "theo.marchetti@team.example"),
]


def clear_all(conn: Connection) -> None:
    for table in ALL_TABLES:
        conn.execute(delete(table))


def _load_teammates(conn: Connection, created: datetime) -> list[int]:
    return [
        add_row(conn, users, name=name, email=email, created_at=created, updated_at=created)
        for name, email in TEAMMATES
    ]


def by(team: list[int], i: int) -> dict[str, int]:
    """The teammate who added and last changed the `i`th record of its kind. Taken in turn,
    not from the random generator, so the rest of the data stays as it was."""
    return {"created_by": team[i % len(team)], "updated_by": team[i % len(team)]}


def at(day: date, hour: int, minute: int = 0) -> datetime:
    """A local time on `day`, as UTC."""
    return datetime.combine(day, time(hour, minute)).astimezone(UTC)


def month_day(today: date, months_back: int, day: int) -> date:
    years, month_index = divmod(today.month - 1 - months_back, 12)
    return date(today.year + years, month_index + 1, day)


# Organizations: name, industry, website, notes (about half have notes).
ORGANIZATIONS = [
    (
        "Northwind Traders",
        "Retail",
        "northwind.example",
        "Family-owned wholesaler with 14 stores. Buys through a central purchasing team.",
    ),
    ("Greybridge Logistics", "Logistics", "greybridge.example", None),
    (
        "Tidewater Bank",
        "Financial services",
        "tidewaterbank.example",
        "Regional bank. Any purchase over $50,000 goes to the board.",
    ),
    ("Larkspur Health", "Healthcare", "larkspurhealth.example", None),
    (
        "Summit Outdoor",
        "Retail",
        "summitoutdoor.example",
        "Outdoor gear chain with 12 stores. Busy season starts in March.",
    ),
    ("Marlow & Finch", "Software", "marlowfinch.example", None),
    ("Acme Robotics", "Manufacturing", "acmerobotics.example", "Builds robot cells for food packaging lines."),
    ("Copperleaf Hotels", "Hospitality", "copperleafhotels.example", None),
    (
        "Brightwater Clinics",
        "Healthcare",
        "brightwaterclinics.example",
        "Eight clinics. IT is run by one person, Owen, who prefers email.",
    ),
    ("Halden Freight", "Logistics", "haldenfreight.example", None),
    (
        "Pinecrest College",
        "Education",
        "pinecrest.example",
        "Budget year starts in July. Purchases go through the college's IT committee.",
    ),
    ("Fenwick Tools", "Manufacturing", "fenwicktools.example", None),
]

# Contacts: name, organization (or None), job title, status.
CONTACTS = [
    ("Ana Ruiz", "Northwind Traders", "Head of Purchasing", "customer"),
    ("Liam Porter", "Northwind Traders", "Operations Manager", "qualified"),
    ("Sofia Marsh", "Northwind Traders", "Store Systems Lead", "lead"),
    ("Marcus Hale", "Greybridge Logistics", "Fleet Director", "customer"),
    ("Priya Raman", "Greybridge Logistics", "Head of Operations", "qualified"),
    ("Ethan Cole", "Greybridge Logistics", "IT Manager", "lead"),
    ("Grace Okafor", "Tidewater Bank", "Chief Operating Officer", "customer"),
    ("Henry Vaughn", "Tidewater Bank", "Head of Branch Network", "qualified"),
    ("Isla Brennan", "Tidewater Bank", "Procurement Officer", "lead"),
    ("Jonas Weber", "Larkspur Health", "IT Director", "customer"),
    ("Nadia Flores", "Larkspur Health", "Practice Manager", "qualified"),
    ("Oscar Lindqvist", "Larkspur Health", "Clinical Systems Analyst", "lead"),
    ("Dana Kim", "Summit Outdoor", "Retail Operations Director", "customer"),
    ("Ravi Patel", "Summit Outdoor", "Head of Ecommerce", "lead"),
    ("Felix Grant", "Marlow & Finch", "Managing Partner", "customer"),
    ("Amara Osei", "Marlow & Finch", "Office Manager", "lead"),
    ("Mei Chen", "Acme Robotics", "Plant Manager", "customer"),
    ("Daniel Brooks", "Acme Robotics", "Engineering Lead", "qualified"),
    ("Hannah Schultz", "Acme Robotics", "Purchasing Manager", "lead"),
    ("Lucas Moreau", "Copperleaf Hotels", "General Manager", "customer"),
    ("Zoe Whitfield", "Copperleaf Hotels", "Guest Experience Manager", "qualified"),
    ("Arjun Mehta", "Copperleaf Hotels", "IT Coordinator", "lead"),
    ("Owen Gallagher", "Brightwater Clinics", "IT Manager", "customer"),
    ("Fatima Yusuf", "Brightwater Clinics", "Operations Director", "qualified"),
    ("Samuel Ortiz", "Brightwater Clinics", "Finance Manager", "lead"),
    ("Tom Becker", "Halden Freight", "Depot Operations Manager", "customer"),
    ("Elena Novak", "Halden Freight", "Logistics Planner", "qualified"),
    ("Ryan Doyle", "Halden Freight", "Warehouse Supervisor", "lead"),
    ("Claire Bennett", "Pinecrest College", "Director of IT Services", "customer"),
    ("Victor Huang", "Pinecrest College", "Head Librarian", "qualified"),
    ("Maya Johansson", "Pinecrest College", "Facilities Manager", "lead"),
    ("Peter Lang", "Fenwick Tools", "Operations Director", "customer"),
    ("Rosa Delgado", "Fenwick Tools", "Sales Operations Lead", "qualified"),
    ("Ben Okoye", "Fenwick Tools", "Purchasing Assistant", "lead"),
    ("Mira Solis", None, "Independent Consultant", "lead"),
    ("Jack Whelan", None, "Freelance Designer", "lead"),
]


@dataclass
class SampleDeal:
    name: str
    organization: str | None
    contact: str | None
    value: int
    stage: str
    close: int | tuple[int, int] | None  # days from today (open), or (months back, day) when closed
    probability: int | None = None  # set by hand
    reached: str = "new"  # the furthest open stage a lost deal got to
    last_move: int | None = None  # days ago the deal last changed stage, for open deals
    history: list = field(default_factory=list)


# Each column top to bottom. Open deals close over the next four months; four are late.
DEALS = [
    SampleDeal("Patient portal pilot", "Brightwater Clinics", "Fatima Yusuf", 18000, "new", 97),
    SampleDeal("Guest Wi-Fi upgrade", "Copperleaf Hotels", "Arjun Mehta", 24000, "new", 117),
    SampleDeal("Route planning add-on", "Halden Freight", "Ryan Doyle", 9500, "new", 61),
    SampleDeal("Staff training package", "Pinecrest College", "Maya Johansson", 6000, "new", 105),
    SampleDeal("Spare parts catalogue", "Fenwick Tools", "Ben Okoye", 4200, "new", 76),
    SampleDeal("Website redesign enquiry", None, None, 2000, "new", None),
    SampleDeal("Warehouse scanners", "Northwind Traders", "Liam Porter", 32000, "qualified", 33, last_move=2),
    SampleDeal("Fleet telematics", "Greybridge Logistics", "Ethan Cole", 38500, "qualified", -12, last_move=40),
    SampleDeal("Branch kiosks", "Tidewater Bank", "Henry Vaughn", 60000, "qualified", 82, probability=25, last_move=21),
    SampleDeal("Clinic scheduling", "Larkspur Health", "Nadia Flores", 45000, "qualified", 68, last_move=17),
    SampleDeal("POS rollout, 12 stores", "Summit Outdoor", "Ravi Patel", 28000, "qualified", 45, last_move=26),
    SampleDeal("Annual support plan", "Marlow & Finch", "Felix Grant", 12000, "qualified", 61, last_move=12),
    SampleDeal("Line sensors retrofit", "Acme Robotics", "Daniel Brooks", 74000, "proposal", 27, last_move=9),
    SampleDeal("Booking engine", "Copperleaf Hotels", "Zoe Whitfield", 52000, "proposal", -18, last_move=48),
    SampleDeal("Records migration", "Brightwater Clinics", "Owen Gallagher", 41000, "proposal", 35, last_move=14),
    SampleDeal("Depot cameras", "Halden Freight", "Tom Becker", 15600, "proposal", -6, last_move=30),
    SampleDeal("Library system", "Pinecrest College", "Victor Huang", 19800, "proposal", 54, last_move=5),
    SampleDeal("Fraud alerts module", "Tidewater Bank", "Grace Okafor", 120000, "negotiation", 15, last_move=8),
    SampleDeal("Telehealth licences", "Larkspur Health", "Jonas Weber", 27500, "negotiation", 4, last_move=1),
    SampleDeal("Cold-chain monitoring", "Northwind Traders", "Ana Ruiz", 56000, "negotiation", 19, last_move=11),
    SampleDeal("Loyalty app", "Summit Outdoor", "Dana Kim", 33000, "negotiation", -14, probability=60, last_move=35),
    # Won over the past 12 months, newest first. The first two close this month.
    SampleDeal("Inventory sync", "Fenwick Tools", "Peter Lang", 24000, "won", (0, -3)),
    SampleDeal("Campus Wi-Fi", "Pinecrest College", "Claire Bennett", 34000, "won", (0, -9)),
    SampleDeal("Support renewal", "Marlow & Finch", "Felix Grant", 15000, "won", (1, 27)),
    SampleDeal("Freight portal", "Halden Freight", "Tom Becker", 21000, "won", (1, 9)),
    SampleDeal("Payments gateway", "Tidewater Bank", "Grace Okafor", 62000, "won", (2, 18)),
    SampleDeal("Room sensors", "Copperleaf Hotels", "Lucas Moreau", 47000, "won", (4, 22)),
    SampleDeal("Training days", "Pinecrest College", "Claire Bennett", 18000, "won", (5, 11)),
    SampleDeal("Lab tablets", "Larkspur Health", "Jonas Weber", 23000, "won", (6, 28)),
    SampleDeal("Shelf labels", "Summit Outdoor", "Dana Kim", 31000, "won", (6, 6)),
    SampleDeal("Robot cell audit", "Acme Robotics", "Mei Chen", 26500, "won", (7, 15)),
    SampleDeal("Dock scheduling", "Greybridge Logistics", "Marcus Hale", 38000, "won", (8, 20)),
    SampleDeal("Asset tags", "Northwind Traders", "Ana Ruiz", 15000, "won", (10, 14)),
    SampleDeal("Clinic Wi-Fi", "Brightwater Clinics", "Owen Gallagher", 22000, "won", (11, 9)),
    # Lost, newest first, each with the furthest stage it reached.
    SampleDeal("Kiosk refresh", "Copperleaf Hotels", "Lucas Moreau", 21000, "lost", (1, 16), reached="proposal"),
    SampleDeal("Handheld printers", "Northwind Traders", "Sofia Marsh", 12500, "lost", (2, 2), reached="qualified"),
    SampleDeal("ERP connector", "Acme Robotics", "Hannah Schultz", 44000, "lost", (3, 25), reached="negotiation"),
    SampleDeal("Visitor badges", "Pinecrest College", "Maya Johansson", 9000, "lost", (5, 17), reached="new"),
    SampleDeal("Driver app", "Greybridge Logistics", "Priya Raman", 30000, "lost", (7, 8), reached="proposal"),
    SampleDeal("Signage screens", "Summit Outdoor", "Ravi Patel", 14000, "lost", (10, 21), reached="new"),
]

# The 12 open follow-ups: (description, type, "deal" or "contact", record name,
# follow-up date in days from today, logged how many days ago).
OPEN_FOLLOW_UPS = [
    ("Call Tom Becker about the revised quote", "call", "deal", "Depot cameras", -4, 9),
    ("Send case studies to Priya Raman", "email", "contact", "Priya Raman", -2, 8),
    ("Chase the signed order form", "note", "deal", "Loyalty app", -1, 6),
    ("Confirm the demo time with Larkspur IT", "call", "deal", "Telehealth licences", 0, 7),
    ("Email the pricing sheet to Jonas Weber", "note", "contact", "Jonas Weber", 0, 10),
    ("Prepare contract changes", "note", "deal", "Fraud alerts module", 2, 8),
    ("Check in after the site visit", "call", "contact", "Mei Chen", 4, 12),
    ("Book the kickoff call", "email", "deal", "Cold-chain monitoring", 5, 11),
    ("Quarterly review call", "call", "contact", "Grace Okafor", 11, 13),
    ("Send the renewal reminder", "email", "deal", "Annual support plan", 16, 12),
    ("Ask about budget approval", "call", "deal", "Branch kiosks", 18, 9),
    ("Share the proposal draft", "email", "deal", "Records migration", 19, 14),
]

# The latest things that happened: (description, type, kind, record, days ago, hour, minute).
RECENT_ACTIVITIES = [
    ("Sent the revised order form to Dana Kim", "email", "deal", "Loyalty app", 1, 17, 40),
    ("Tom wants cameras at two more depots before signing", "call", "deal", "Depot cameras", 1, 11, 30),
    ("Budget confirmed for the first quarter", "note", "deal", "Branch kiosks", 2, 16, 45),
    ("Site visit went well, Mei asked about training", "call", "contact", "Mei Chen", 3, 14, 30),
    ("Introduction and product overview", "email", "contact", "Priya Raman", 4, 10, 0),
    ("Grace prefers calls on Tuesdays", "note", "contact", "Grace Okafor", 6, 13, 15),
]

DEAL_NOTES = {
    "call": [
        "Call with {first} about the rollout timeline",
        "{first} asked for references from a similar customer",
        "Talked through the pricing options with {first}",
        "Left a voicemail for {first}",
        "Went through the requirements with {first}",
        "{first} confirmed who signs off the budget",
    ],
    "email": [
        "Sent {first} the product overview",
        "Sent the updated quote",
        "Shared two case studies",
        "Answered the open questions from the last meeting",
        "Sent the draft statement of work",
        "Sent the meeting notes and next steps",
    ],
    "note": [
        "Decision expected after their board meeting",
        "They're also talking to one other supplier",
        "Needs sign-off from finance",
        "Asked for a pilot at one site first",
        "Main concern is how long the rollout takes",
        "Price is fine, timing is the question",
    ],
}
CONTACT_NOTES = {
    "call": [
        "Intro call with {first}",
        "Catch-up call with {first}",
        "{first} mentioned a new project next quarter",
    ],
    "email": [
        "Sent {first} a short product update",
        "Thanked {first} for the meeting",
        "Sent {first} the event invitation",
    ],
    "note": [
        "{first} prefers email to calls",
        "{first} is new in the role",
        "Met {first} at the trade show",
    ],
}


def _close_date(deal: SampleDeal, today: date) -> date | None:
    if deal.close is None:
        return None
    if isinstance(deal.close, int):
        return today + timedelta(days=deal.close)
    months_back, day = deal.close
    if months_back == 0:
        # Won this month: between the 1st and today, so it stays in this month on any day.
        return max(today + timedelta(days=day), today.replace(day=1))
    return month_day(today, months_back, day)


def _path(deal: SampleDeal) -> list[str]:
    """The stages the deal went through, ending at its current one."""
    if deal.stage in OPEN_PATH:
        return OPEN_PATH[: OPEN_PATH.index(deal.stage) + 1]
    if deal.stage == "won":
        return [*OPEN_PATH, "won"]
    return [*OPEN_PATH[: OPEN_PATH.index(deal.reached) + 1], "lost"]


@dataclass
class LoadedDeal:
    """A sample deal as saved, for the events and activities that go with it."""

    id: int
    name: str
    contact_id: int | None
    created_day: date
    last_day: date  # the last day it was active: its close date, or today while it's open
    won_at: datetime | None


def _load_organizations(conn: Connection, created: datetime, team: list[int]) -> dict[str, int]:
    return {
        name: add_row(
            conn,
            organizations,
            name=name,
            industry=industry,
            website=f"https://{website}",
            notes=notes,
            created_at=created,
            updated_at=created,
            **by(team, i),
        )
        for i, (name, industry, website, notes) in enumerate(ORGANIZATIONS)
    }


def _load_contacts(
    conn: Connection, rng: random.Random, created: datetime, org_ids: dict[str, int], team: list[int]
) -> dict[str, int]:
    domains = {name: website for name, _i, website, _n in ORGANIZATIONS}
    contact_ids = {}
    for i, (name, org, title, status) in enumerate(CONTACTS):
        first, last = name.split(" ", 1)
        domain = domains[org] if org else "mailbox.example"
        contact_ids[name] = add_row(
            conn,
            contacts,
            name=name,
            email=f"{first.lower()}.{last.lower()}@{domain}",
            phone=f"{rng.choice(['212', '312', '415', '617', '206', '303'])}-555-01{i + 10:02d}",
            job_title=title,
            organization_id=org_ids[org] if org else None,
            status=status,
            created_at=created,
            updated_at=created,
            **by(team, i),
        )
    return contact_ids


def _last_move_day(deal: SampleDeal, close_date: date | None, today: date, rng: random.Random) -> date:
    if deal.stage in CLOSED_STAGES and close_date is not None:
        return close_date
    return today - timedelta(days=deal.last_move or rng.randint(20, 45))


def _load_stage_changes(
    conn: Connection,
    rng: random.Random,
    today: date,
    deal_id: int,
    steps: list[tuple[str, str]],
    days: list[date],
    created_at: datetime,
) -> datetime:
    """Records each step with its day. Returns when the last one happened."""
    changed_at = created_at
    for (from_stage, to_stage), day in zip(steps, days, strict=True):
        when = at(day, rng.randint(9, 17), rng.choice([5, 12, 20, 35, 40, 50]))
        if day >= today:
            when = at(today, 0, 5)
        changed_at = max(when, changed_at + timedelta(minutes=1))
        conn.execute(
            insert(stage_changes).values(
                deal_id=deal_id, from_stage=from_stage, to_stage=to_stage, changed_at=changed_at
            )
        )
    return changed_at


def _load_deal(
    conn: Connection,
    rng: random.Random,
    today: date,
    deal: SampleDeal,
    position: int,
    organization_id: int | None,
    contact_id: int | None,
    who: dict[str, int],
) -> LoadedDeal:
    close_date = _close_date(deal, today)
    steps = list(pairwise(_path(deal)))
    # When each stage was reached, ending at the last move.
    days = []
    day = _last_move_day(deal, close_date, today, rng)
    for _step in steps:
        days.append(day)
        day -= timedelta(days=rng.randint(6, 20))
    days.reverse()
    created_day = day - timedelta(days=rng.randint(3, 10))
    created_at = at(created_day, rng.randint(9, 16), rng.choice([0, 15, 30, 45]))

    deal_id = add_row(
        conn,
        deals,
        name=deal.name,
        organization_id=organization_id,
        contact_id=contact_id,
        stage=deal.stage,
        value=deal.value,
        probability=deal.probability if deal.probability is not None else USUAL_PROBABILITY[deal.stage],
        close_date=close_date,
        position=position,
        created_at=created_at,
        updated_at=created_at,
        **who,
    )
    changed_at = _load_stage_changes(conn, rng, today, deal_id, steps, days, created_at)
    return LoadedDeal(
        id=deal_id,
        name=deal.name,
        contact_id=contact_id,
        created_day=created_day,
        last_day=close_date if deal.stage in CLOSED_STAGES and close_date is not None else today,
        won_at=changed_at if deal.stage == "won" else None,
    )


def _load_deals(
    conn: Connection,
    rng: random.Random,
    today: date,
    org_ids: dict[str, int],
    contact_ids: dict[str, int],
    team: list[int],
) -> list[LoadedDeal]:
    positions = dict.fromkeys(STAGE_ORDER, 0)
    loaded = []
    for i, deal in enumerate(DEALS):
        organization_id = org_ids[deal.organization] if deal.organization else None
        contact_id = contact_ids[deal.contact] if deal.contact else None
        loaded.append(
            _load_deal(conn, rng, today, deal, positions[deal.stage], organization_id, contact_id, by(team, i))
        )
        positions[deal.stage] += 1
    return loaded


def _load_became_customer(conn: Connection, loaded: list[LoadedDeal]) -> None:
    """Every won deal's main contact became a customer when their first deal was won."""
    first_win: dict[int, tuple[datetime, LoadedDeal]] = {}
    for deal in loaded:
        if deal.won_at is None or deal.contact_id is None:
            continue
        if deal.contact_id not in first_win or deal.won_at < first_win[deal.contact_id][0]:
            first_win[deal.contact_id] = (deal.won_at, deal)
    for contact_id, (won_at, deal) in first_win.items():
        conn.execute(
            insert(contact_events).values(
                contact_id=contact_id,
                kind="became_customer",
                deal_id=deal.id,
                deal_name=deal.name,
                occurred_at=won_at,
            )
        )


def _load_activities(
    conn: Connection,
    rng: random.Random,
    today: date,
    contact_ids: dict[str, int],
    loaded: list[LoadedDeal],
    team: list[int],
) -> None:
    deal_ids = {deal.name: deal.id for deal in loaded}
    first_names = {contact_id: name.split(" ")[0] for name, contact_id in contact_ids.items()}
    rows = []

    def add(kind, record, description, type_, occurred, follow_up=None, done=False):
        rows.append(
            {
                "type": type_,
                "contact_id": contact_ids[record] if kind == "contact" else None,
                "deal_id": deal_ids[record] if kind == "deal" else None,
                "description": description,
                "occurred_at": occurred,
                "follow_up_date": follow_up,
                "done": done,
                "created_at": occurred,
                "updated_at": occurred,
                **by(team, len(rows)),
            }
        )

    for description, type_, kind, record, due, logged in OPEN_FOLLOW_UPS:
        add(kind, record, description, type_, at(today - timedelta(days=logged), 10, 30), today + timedelta(days=due))
    for description, type_, kind, record, days_ago, hour, minute in RECENT_ACTIVITIES:
        add(kind, record, description, type_, at(today - timedelta(days=days_ago), hour, minute))

    # The rest: spread over the past six months, a week ago or earlier, on deals
    # that were active then and on contacts.
    window_start = today - timedelta(days=180)
    window_end = today - timedelta(days=7)
    deal_targets = []
    for deal in loaded:
        first_day = max(deal.created_day, window_start)
        last_day = min(deal.last_day, window_end)
        if first_day <= last_day:
            deal_targets.append((deal, first_day, last_day))
    contact_names = [c[0] for c in CONTACTS]

    done_left = 6
    while len(rows) < 120:
        type_ = rng.choice(["call", "email", "note"])
        if rng.random() < 0.65:
            deal, first_day, last_day = rng.choice(deal_targets)
            if deal.contact_id is None:
                type_ = "note"  # nobody to call or email yet
            first = first_names[deal.contact_id] if deal.contact_id is not None else ""
            text = rng.choice(DEAL_NOTES[type_]).format(first=first)
            kind, record = "deal", deal.name
        else:
            record = rng.choice(contact_names)
            text = rng.choice(CONTACT_NOTES[type_]).format(first=record.split(" ")[0])
            kind, first_day, last_day = "contact", window_start, window_end
        day = first_day + timedelta(days=rng.randint(0, (last_day - first_day).days))
        occurred = at(day, rng.randint(9, 17), rng.choice([0, 10, 20, 30, 40, 50]))
        follow_up = None
        if done_left and (window_end - day).days > 14 and rng.random() < 0.2:
            # A follow-up that's already been done.
            follow_up = day + timedelta(days=rng.randint(3, 10))
            done_left -= 1
        add(kind, record, text, type_, occurred, follow_up, follow_up is not None)

    conn.execute(insert(activities), rows)


def load_sample(conn: Connection, today: date) -> None:
    # Everything draws from the one generator, so the order here decides the data.
    rng = random.Random(SEED)
    created = at(today - timedelta(days=500), 9)
    team = _load_teammates(conn, created)
    org_ids = _load_organizations(conn, created, team)
    contact_ids = _load_contacts(conn, rng, created, org_ids, team)
    loaded = _load_deals(conn, rng, today, org_ids, contact_ids, team)
    _load_became_customer(conn, loaded)
    _load_activities(conn, rng, today, contact_ids, loaded, team)


def load_large(conn: Connection, today: date) -> None:
    """300 organizations, 300 contacts, 300 deals and 2,000 activities, for the speed tests."""
    rng = random.Random(SEED + 1)
    created = at(today - timedelta(days=400), 9)
    team = _load_teammates(conn, created)
    industries = [
        "Software",
        "Manufacturing",
        "Healthcare",
        "Retail",
        "Logistics",
        "Financial services",
        "Education",
        "Hospitality",
    ]
    words = [
        "North",
        "Grey",
        "Tide",
        "Lark",
        "Summit",
        "Marlow",
        "Acme",
        "Copper",
        "Bright",
        "Hal",
        "Pine",
        "Fen",
        "Oak",
        "River",
        "Stone",
        "Silver",
        "Harbor",
        "Maple",
        "Cedar",
        "Iron",
    ]
    kinds = [
        "Traders",
        "Logistics",
        "Bank",
        "Health",
        "Outdoor",
        "Partners",
        "Robotics",
        "Hotels",
        "Clinics",
        "Freight",
        "College",
        "Tools",
        "Foods",
        "Energy",
        "Labs",
    ]

    org_rows = []
    for i in range(300):
        name = f"{rng.choice(words)}{rng.choice(words).lower()} {rng.choice(kinds)} {i + 1}"
        org_rows.append(
            {
                "name": name,
                "industry": rng.choice(industries),
                "website": f"https://org{i + 1}.example",
                "notes": "Large test set." if i % 2 else None,
                "created_at": created,
                "updated_at": created,
                **by(team, i),
            }
        )
    conn.execute(insert(organizations), org_rows)
    org_ids = [r.id for r in conn.execute(organizations.select().with_only_columns(organizations.c.id))]

    firsts = [c[0].split(" ")[0] for c in CONTACTS]
    lasts = [c[0].split(" ")[1] for c in CONTACTS]
    contact_rows = []
    for i in range(300):
        first, last = rng.choice(firsts), rng.choice(lasts)
        contact_rows.append(
            {
                "name": f"{first} {last} {i + 1}",
                "email": f"person{i + 1}@large.example",
                "phone": f"212-555-01{i % 100:02d}",
                "job_title": rng.choice(["Buyer", "Director", "Manager", None]),
                "organization_id": rng.choice(org_ids) if i % 10 else None,
                "status": rng.choice(["lead", "qualified", "customer"]),
                "created_at": created,
                "updated_at": created,
                **by(team, i),
            }
        )
    conn.execute(insert(contacts), contact_rows)
    contact_ids = [r.id for r in conn.execute(contacts.select().with_only_columns(contacts.c.id))]

    deal_rows = []
    positions = {stage: 0 for stage in STAGE_ORDER}
    for i in range(300):
        stage = rng.choice(STAGE_ORDER)
        if stage in ("won", "lost"):
            close = today - timedelta(days=rng.randint(0, 360))
        else:
            close = today + timedelta(days=rng.randint(-20, 120))
        deal_rows.append(
            {
                "name": f"Large deal {i + 1}",
                "organization_id": rng.choice(org_ids),
                "contact_id": rng.choice(contact_ids) if i % 7 else None,
                "stage": stage,
                "value": rng.randint(1, 120) * 1000,
                "probability": USUAL_PROBABILITY[stage],
                "close_date": close,
                "position": positions[stage],
                "created_at": created,
                "updated_at": created,
                **by(team, i),
            }
        )
        positions[stage] += 1
    conn.execute(insert(deals), deal_rows)
    deal_rows_db = conn.execute(deals.select().with_only_columns(deals.c.id, deals.c.stage)).all()
    deal_ids = [r.id for r in deal_rows_db]

    change_rows = []
    for row in deal_rows_db:
        if row.stage == "new":
            continue
        path = _path(SampleDeal("", None, None, 0, row.stage, None, reached="proposal"))
        when = at(today - timedelta(days=200), 10)
        for from_stage, to_stage in pairwise(path):
            when += timedelta(days=rng.randint(3, 20))
            change_rows.append(
                {
                    "deal_id": row.id,
                    "from_stage": from_stage,
                    "to_stage": to_stage,
                    "changed_at": min(when, at(today - timedelta(days=1), 10)),
                }
            )
    conn.execute(insert(stage_changes), change_rows)

    activity_rows = []
    for i in range(2000):
        on_deal = i % 2 == 0
        occurred = at(today - timedelta(days=rng.randint(1, 180)), rng.randint(9, 17))
        follow_up = today + timedelta(days=rng.randint(-10, 30)) if i % 20 == 0 else None
        activity_rows.append(
            {
                "type": rng.choice(["call", "email", "note"]),
                "contact_id": None if on_deal else rng.choice(contact_ids),
                "deal_id": rng.choice(deal_ids) if on_deal else None,
                "description": f"Large set activity {i + 1}",
                "occurred_at": occurred,
                "follow_up_date": follow_up,
                "done": False,
                "created_at": occurred,
                "updated_at": occurred,
                **by(team, i),
            }
        )
    conn.execute(insert(activities), activity_rows)
