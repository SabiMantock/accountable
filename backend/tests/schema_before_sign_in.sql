-- The schema main made before sign-in and migrations existed (backend/tests/test_migrations.py).
CREATE TABLE activities (
	id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
	type VARCHAR(10) NOT NULL,
	contact_id INTEGER,
	deal_id INTEGER,
	description TEXT NOT NULL,
	occurred_at DATETIME NOT NULL,
	follow_up_date DATE,
	done BOOLEAN DEFAULT 0 NOT NULL,
	created_at DATETIME NOT NULL,
	updated_at DATETIME NOT NULL,
	CONSTRAINT activities_type CHECK (type IN ('note', 'call', 'email')),
	CONSTRAINT activities_one_parent CHECK ((contact_id IS NULL AND deal_id IS NOT NULL) OR (contact_id IS NOT NULL AND deal_id IS NULL)),
	CONSTRAINT activities_done CHECK (done = false OR follow_up_date IS NOT NULL),
	FOREIGN KEY(contact_id) REFERENCES contacts (id) ON DELETE CASCADE,
	FOREIGN KEY(deal_id) REFERENCES deals (id) ON DELETE CASCADE
);
CREATE TABLE contact_events (
	id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
	contact_id INTEGER NOT NULL,
	kind VARCHAR(30) NOT NULL,
	deal_id INTEGER,
	deal_name VARCHAR(200) NOT NULL,
	occurred_at DATETIME NOT NULL,
	CONSTRAINT contact_events_kind CHECK (kind IN ('became_customer')),
	FOREIGN KEY(contact_id) REFERENCES contacts (id) ON DELETE CASCADE,
	FOREIGN KEY(deal_id) REFERENCES deals (id) ON DELETE SET NULL
);
CREATE TABLE contacts (
	id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
	name VARCHAR(200) NOT NULL,
	email TEXT,
	phone TEXT,
	job_title TEXT,
	organization_id INTEGER,
	status VARCHAR(20) DEFAULT 'lead' NOT NULL,
	created_at DATETIME NOT NULL,
	updated_at DATETIME NOT NULL,
	CONSTRAINT contacts_status CHECK (status IN ('lead', 'qualified', 'customer')),
	FOREIGN KEY(organization_id) REFERENCES organizations (id) ON DELETE SET NULL
);
CREATE TABLE deals (
	id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
	name VARCHAR(200) NOT NULL,
	organization_id INTEGER,
	contact_id INTEGER,
	stage VARCHAR(20) NOT NULL,
	value INTEGER NOT NULL,
	probability INTEGER NOT NULL,
	close_date DATE,
	position INTEGER DEFAULT '0' NOT NULL,
	created_at DATETIME NOT NULL,
	updated_at DATETIME NOT NULL,
	CONSTRAINT deals_stage CHECK (stage IN ('new', 'qualified', 'proposal', 'negotiation', 'won', 'lost')),
	CONSTRAINT deals_value CHECK (value >= 0),
	CONSTRAINT deals_probability CHECK (probability >= 0 AND probability <= 100),
	FOREIGN KEY(organization_id) REFERENCES organizations (id) ON DELETE SET NULL,
	FOREIGN KEY(contact_id) REFERENCES contacts (id) ON DELETE SET NULL
);
CREATE TABLE organizations (
	id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
	name VARCHAR(200) NOT NULL,
	website TEXT,
	industry TEXT,
	notes TEXT,
	created_at DATETIME NOT NULL,
	updated_at DATETIME NOT NULL
);
CREATE TABLE stage_changes (
	id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
	deal_id INTEGER NOT NULL,
	from_stage VARCHAR(20) NOT NULL,
	to_stage VARCHAR(20) NOT NULL,
	changed_at DATETIME NOT NULL,
	FOREIGN KEY(deal_id) REFERENCES deals (id) ON DELETE CASCADE
);
CREATE INDEX ix_activities_contact_id ON activities (contact_id);
CREATE INDEX ix_activities_deal_id ON activities (deal_id);
CREATE INDEX ix_activities_follow_up_date ON activities (follow_up_date);
CREATE INDEX ix_contact_events_contact_id ON contact_events (contact_id);
CREATE INDEX ix_contact_events_deal_id ON contact_events (deal_id);
CREATE INDEX ix_contacts_organization_id ON contacts (organization_id);
CREATE INDEX ix_deals_contact_id ON deals (contact_id);
CREATE INDEX ix_deals_organization_id ON deals (organization_id);
CREATE INDEX ix_deals_stage_position ON deals (stage, position);
CREATE INDEX ix_stage_changes_deal_id ON stage_changes (deal_id);
