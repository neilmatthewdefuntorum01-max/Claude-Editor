CREATE TABLE employees (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL, system_prompt TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT '', model TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'IDLE', created_at TEXT NOT NULL
);
CREATE TABLE projects (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', project_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','completed','failed','cancelled')),
  options TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE tasks (
  id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  employee_id TEXT REFERENCES employees(id), step TEXT NOT NULL, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','assigned','in_progress','waiting_approval','completed','failed','cancelled')),
  priority INTEGER NOT NULL DEFAULT 5, input_data TEXT NOT NULL DEFAULT '{}', output_data TEXT, error_message TEXT NOT NULL DEFAULT '',
  attempts INTEGER NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '', tried TEXT NOT NULL DEFAULT '[]',
  started_at TEXT, ended_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  UNIQUE (project_id, step)
);
CREATE INDEX tasks_status ON tasks(status, priority);
CREATE INDEX tasks_employee ON tasks(employee_id);
CREATE TABLE task_dependencies (
  id INTEGER PRIMARY KEY, task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  depends_on_task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  UNIQUE (task_id, depends_on_task_id), CHECK (task_id <> depends_on_task_id)
);
CREATE INDEX dependencies_on ON task_dependencies(depends_on_task_id);
CREATE TABLE assets (
  id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  asset_type TEXT NOT NULL, file_path TEXT NOT NULL UNIQUE, metadata TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL
);
CREATE INDEX assets_project ON assets(project_id, asset_type);
CREATE TABLE approvals (
  id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  task_id INTEGER REFERENCES tasks(id) ON DELETE CASCADE, approval_type TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','approved','rejected','cancelled')),
  note TEXT NOT NULL DEFAULT '', requested_at TEXT NOT NULL, approved_at TEXT
);
CREATE INDEX approvals_open ON approvals(status, project_id);
CREATE TABLE activity_logs (
  id INTEGER PRIMARY KEY, employee_id TEXT REFERENCES employees(id), project_id INTEGER REFERENCES projects(id) ON DELETE CASCADE,
  action TEXT NOT NULL, details TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL
);
CREATE INDEX activity_project ON activity_logs(project_id, id);
CREATE TABLE ai_usage (
  id INTEGER PRIMARY KEY, employee_id TEXT REFERENCES employees(id), project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
  provider TEXT NOT NULL, model TEXT NOT NULL, input_tokens INTEGER NOT NULL, output_tokens INTEGER NOT NULL,
  estimated_cost REAL, created_at TEXT NOT NULL
);
CREATE INDEX usage_project ON ai_usage(project_id);
CREATE TABLE publishing_queue (
  id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  platform TEXT NOT NULL CHECK (platform IN ('youtube','facebook','instagram','tiktok')),
  metadata TEXT NOT NULL DEFAULT '{}', scheduled_at TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved','scheduled','published','failed')),
  approval_id INTEGER REFERENCES approvals(id), published_url TEXT, UNIQUE (project_id, platform)
);
