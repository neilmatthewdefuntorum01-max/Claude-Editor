"""Every read and write the office needs, in one place."""
import json

from .database import now, one, query, tx

J = lambda v: json.dumps(v, ensure_ascii=False)  # noqa: E731


def seed(agents: dict) -> None:
    """Names, roles and prompts follow config/agents.json. A model the owner chose in the app stays."""
    with tx() as c:
        for id, a in agents.items():
            c.execute(
                "INSERT INTO employees(id,name,role,system_prompt,provider,model,created_at) VALUES(?,?,?,?,?,?,?) "
                "ON CONFLICT(id) DO UPDATE SET name=excluded.name, role=excluded.role, system_prompt=excluded.system_prompt",
                (id, a["name"], a["role"], a["system_prompt"], a["provider"], a["model"], now()))


def employees() -> list[dict]:
    return query("""SELECT e.*, (SELECT count(*) FROM tasks t WHERE t.employee_id=e.id AND t.status='completed') completed,
      (SELECT count(*) FROM tasks t WHERE t.employee_id=e.id AND t.status='failed') failed,
      (SELECT count(*) FROM ai_usage u WHERE u.employee_id=e.id) calls,
      (SELECT coalesce(sum(input_tokens+output_tokens),0) FROM ai_usage u WHERE u.employee_id=e.id) tokens,
      (SELECT coalesce(sum(estimated_cost),0) FROM ai_usage u WHERE u.employee_id=e.id) cost,
      (SELECT t.title FROM tasks t WHERE t.employee_id=e.id AND t.status IN ('in_progress','waiting_approval') ORDER BY t.updated_at DESC LIMIT 1) task
      FROM employees e ORDER BY e.rowid""")


def employee(id: str) -> dict | None:
    return one("SELECT * FROM employees WHERE id=?", id)


def update(table: str, id, **values) -> None:
    """Table and column names come from this code only, never from a request."""
    with tx() as c:
        c.execute(f"UPDATE {table} SET {','.join(f'{k}=?' for k in values)} WHERE id=?", (*values.values(), id))


def create_project(name: str, description: str, kind: str, options: dict, steps: list[dict], paused: bool = False) -> int:
    with tx() as c:
        t = now()
        pid = c.execute("INSERT INTO projects(name,description,project_type,options,paused,created_at,updated_at) VALUES(?,?,?,?,?,?,?)", (name, description, kind, J(options), paused, t, t)).lastrowid
        ids = {}
        for i, s in enumerate(steps):
            ids[s["key"]] = c.execute("INSERT INTO tasks(project_id,step,title,priority,created_at,updated_at) VALUES(?,?,?,?,?,?)", (pid, s["key"], s["title"], i, t, t)).lastrowid
            for before in s["after"]:
                c.execute("INSERT INTO task_dependencies(task_id,depends_on_task_id) VALUES(?,?)", (ids[s["key"]], ids[before]))
        return pid


def _project(p: dict | None) -> dict | None:
    if p:
        p["options"] = json.loads(p["options"])
    return p


def project(id: int) -> dict | None:
    return _project(one("SELECT * FROM projects WHERE id=?", id))


def projects() -> list[dict]:
    return [_project(p) for p in query("""SELECT p.*, (SELECT count(*) FROM tasks t WHERE t.project_id=p.id) steps,
      (SELECT count(*) FROM tasks t WHERE t.project_id=p.id AND t.status='completed') done,
      (SELECT coalesce(sum(estimated_cost),0) FROM ai_usage u WHERE u.project_id=p.id) cost FROM projects p ORDER BY p.id DESC""")]


def _task(t: dict | None) -> dict | None:
    if t:
        t["output_data"] = json.loads(t["output_data"]) if t["output_data"] else None
        t["input_data"] = json.loads(t["input_data"])
        t["tried"] = json.loads(t["tried"])
    return t


def task(id: int) -> dict | None:
    return _task(one("SELECT * FROM tasks WHERE id=?", id))


def task_of(project_id: int, step: str) -> dict | None:
    return _task(one("SELECT * FROM tasks WHERE project_id=? AND step=?", project_id, step))


def tasks(project_id: int | None = None) -> list[dict]:
    """For lists: without the outputs, with what each one waits for."""
    where = "WHERE t.project_id=?" if project_id else ""
    rows = query(f"""SELECT t.id,t.project_id,p.name project,t.employee_id,t.step,t.title,t.status,t.priority,t.error_message,t.attempts,t.note,
      t.started_at,t.ended_at,t.created_at,t.updated_at,(SELECT group_concat(depends_on_task_id) FROM task_dependencies d WHERE d.task_id=t.id) after
      FROM tasks t JOIN projects p ON p.id=t.project_id {where} ORDER BY t.project_id DESC, t.priority LIMIT 400""", *([project_id] if project_id else []))
    for r in rows:
        r["after"] = [int(x) for x in (r["after"] or "").split(",") if x]
    return rows


def ready() -> list[dict]:
    """Tasks nobody has taken whose earlier work is all finished."""
    return [_task(t) for t in query("""SELECT t.* FROM tasks t JOIN projects p ON p.id=t.project_id WHERE p.status='active' AND p.paused=0 AND t.status IN ('pending','assigned')
      AND NOT EXISTS (SELECT 1 FROM task_dependencies d JOIN tasks b ON b.id=d.depends_on_task_id WHERE d.task_id=t.id AND b.status<>'completed')
      ORDER BY t.project_id, t.priority""")]


def claim(id: int, employee_id: str, inputs: dict) -> bool:
    """The lock: only one worker can move a task out of the queue, so nothing runs twice."""
    with tx() as c:
        t = now()
        return c.execute("""UPDATE tasks SET status='in_progress', employee_id=?, input_data=?, attempts=attempts+1, error_message='', started_at=coalesce(started_at,?), ended_at=NULL, updated_at=?
          WHERE id=? AND status IN ('pending','assigned') AND (SELECT paused FROM projects p WHERE p.id=project_id)=0""", (employee_id, J(inputs), t, t, id)).rowcount == 1


def finish(id: int, output) -> bool:
    with tx() as c:
        t = now()
        return c.execute("UPDATE tasks SET status='completed', output_data=?, ended_at=?, updated_at=? WHERE id=? AND status='in_progress'", (J(output), t, t, id)).rowcount == 1


def fail(id: int, why: str) -> None:
    with tx() as c:
        t = now()
        c.execute("UPDATE tasks SET status='failed', error_message=?, ended_at=?, updated_at=? WHERE id=?", (why, t, t, id))
        c.execute("UPDATE projects SET status='failed', updated_at=? WHERE id=(SELECT project_id FROM tasks WHERE id=?)", (t, id))


def hold(id: int, kind: str, detail: str, output=None) -> int:
    """The task and its question to the owner are saved together. Returns the question's id, or 0 when the task was cancelled."""
    with tx() as c:
        t = now()
        done = output is not None  # else the step only paused, and that isn't a used-up try
        if not c.execute("UPDATE tasks SET status='waiting_approval', output_data=?, attempts=attempts-?, ended_at=?, updated_at=? WHERE id=? AND status='in_progress'", (J(output) if done else None, 0 if done else 1, t if done else None, t, id)).rowcount:
            return 0
        return c.execute("INSERT INTO approvals(project_id,task_id,approval_type,detail,requested_at) SELECT project_id,id,?,?,? FROM tasks WHERE id=?", (kind, detail, t, id)).lastrowid


def recover() -> int:
    """After a restart: work that was cut off goes back to the queue."""
    with tx() as c:
        c.execute("UPDATE employees SET status='IDLE'")
        # A video whose arrival was cut off is still in its folder and will be taken again.
        c.execute("DELETE FROM projects WHERE project_type='repurpose' AND id NOT IN (SELECT project_id FROM videos)")
        # A post that was being sent may already be out, so it waits until the owner has looked.
        c.execute("""UPDATE publishing_queue SET status='failed', metadata=json_set(metadata,'$.unsure',json('true'),'$.note','The office closed while this was being posted. Look at the account first.') WHERE status='approved'""")
        return c.execute("UPDATE tasks SET status='assigned', updated_at=? WHERE status='in_progress'", (now(),)).rowcount


def redo(project_id: int, step: str, note: str) -> list[int]:
    """Puts one task and everything built on it back in the queue."""
    with tx() as c:
        first = c.execute("SELECT id FROM tasks WHERE project_id=? AND step=?", (project_id, step)).fetchone()["id"]
        ids = [r[0] for r in c.execute("""WITH RECURSIVE later(id) AS (SELECT ? UNION SELECT d.task_id FROM task_dependencies d JOIN later ON d.depends_on_task_id=later.id) SELECT id FROM later""", (first,))]
        marks = ",".join("?" * len(ids))
        c.execute(f"UPDATE tasks SET status='pending', attempts=0, tried='[]', error_message='', note='', output_data=NULL, started_at=NULL, ended_at=NULL, updated_at=? WHERE id IN ({marks})", (now(), *ids))
        c.execute("UPDATE tasks SET note=? WHERE id=?", (note, first))
        # A new version may cost something else, so an old yes to spending doesn't count for it.
        c.execute(f"UPDATE approvals SET status='cancelled' WHERE (status='waiting' OR approval_type='spend') AND task_id IN ({marks})", ids)
        if c.execute(f"SELECT 1 FROM tasks WHERE step='assemble' AND id IN ({marks})", ids).fetchone():  # an old video must not be posted for a new script
            c.execute("DELETE FROM assets WHERE project_id=? AND asset_type IN ('video','animation')", (project_id,))
        c.execute("UPDATE projects SET status='active', updated_at=? WHERE id=?", (now(), project_id))
        return ids


def revive(project_id: int) -> None:
    """Cancelled steps can be done again."""
    with tx() as c:
        c.execute("UPDATE tasks SET status='pending', updated_at=? WHERE project_id=? AND status IN ('cancelled','failed')", (now(), project_id))


def set_options(project_id: int, options: dict) -> None:
    update("projects", project_id, options=J(options))


def drop_project(project_id: int) -> None:
    with tx() as c:
        c.execute("DELETE FROM projects WHERE id=?", (project_id,))


def cancel(project_id: int) -> None:
    with tx() as c:
        c.execute("UPDATE projects SET status='cancelled', updated_at=? WHERE id=?", (now(), project_id))
        c.execute("UPDATE tasks SET status='cancelled', updated_at=? WHERE project_id=? AND status IN ('pending','assigned','in_progress','waiting_approval')", (now(), project_id))
        c.execute("UPDATE approvals SET status='cancelled' WHERE project_id=? AND status='waiting'", (project_id,))


def note_yes(project_id: int, kind: str, detail: str) -> int:
    """Keeps a yes the owner gave with a button, such as Post."""
    with tx() as c:
        return c.execute("INSERT INTO approvals(project_id,approval_type,detail,status,requested_at,approved_at) VALUES(?,?,?,'approved',?,?)", (project_id, kind, detail, now(), now())).lastrowid


def decide(id: int, status: str, note: str) -> dict | None:
    """Answers a waiting question once. Returns None when it was already answered."""
    with tx() as c:
        if not c.execute("UPDATE approvals SET status=?, note=?, approved_at=? WHERE id=? AND status='waiting'", (status, note, now(), id)).rowcount:
            return None
        return dict(c.execute("SELECT * FROM approvals WHERE id=?", (id,)).fetchone())


def answer(task_id: int, kind: str) -> str:
    r = one("SELECT status FROM approvals WHERE task_id=? AND approval_type=? AND status IN ('approved','rejected') ORDER BY id DESC", task_id, kind)
    return r["status"] if r else ""


def approvals() -> list[dict]:
    return query("""SELECT a.*, p.name project, t.step, t.title FROM approvals a JOIN projects p ON p.id=a.project_id LEFT JOIN tasks t ON t.id=a.task_id
      ORDER BY a.status='waiting' DESC, a.id DESC LIMIT 60""")


def log(action: str, details: str = "", employee_id: str | None = None, project_id: int | None = None) -> None:
    with tx() as c:
        c.execute("INSERT INTO activity_logs(employee_id,project_id,action,details,created_at) VALUES(?,?,?,?,?)", (employee_id, project_id, action, details[:1000], now()))


def add_asset(project_id: int, kind: str, path: str, meta: dict) -> None:
    with tx() as c:
        c.execute("INSERT INTO assets(project_id,asset_type,file_path,metadata,created_at) VALUES(?,?,?,?,?) ON CONFLICT(file_path) DO UPDATE SET metadata=excluded.metadata, created_at=excluded.created_at",
                  (project_id, kind, path, J(meta), now()))


def assets(project_id: int | None = None) -> list[dict]:
    rows = query(f"SELECT a.*, p.name project FROM assets a JOIN projects p ON p.id=a.project_id {'WHERE a.project_id=?' if project_id else "WHERE a.asset_type<>'still'"} ORDER BY a.id DESC LIMIT 500", *([project_id] if project_id else []))
    for r in rows:
        r["metadata"] = json.loads(r["metadata"])
    return rows


def add_usage(employee_id: str, project_id: int | None, provider: str, model: str, tin: int, tout: int, cost: float | None) -> None:
    with tx() as c:
        c.execute("INSERT INTO ai_usage(employee_id,project_id,provider,model,input_tokens,output_tokens,estimated_cost,created_at) VALUES(?,?,?,?,?,?,?,?)",
                  (employee_id, project_id, provider, model, tin, tout, cost, now()))


def spent(project_id: int) -> float:
    return one("SELECT coalesce(sum(estimated_cost),0) usd FROM ai_usage WHERE project_id=?", project_id)["usd"]


def queue_post(project_id: int, platform: str, meta: dict) -> None:
    with tx() as c:
        c.execute("""INSERT INTO publishing_queue(project_id,platform,metadata) VALUES(?,?,?) ON CONFLICT(project_id,platform)
          DO UPDATE SET metadata=CASE WHEN status IN ('published','scheduled') THEN metadata ELSE excluded.metadata END, status=CASE WHEN status IN ('published','scheduled') THEN status ELSE 'draft' END, approval_id=CASE WHEN status IN ('published','scheduled') THEN approval_id END""",
                  (project_id, platform, J(meta)))


def posts(id: int | None = None) -> list[dict]:
    rows = query(f"SELECT q.*, p.name project FROM publishing_queue q JOIN projects p ON p.id=q.project_id {'WHERE q.id=?' if id else ''} ORDER BY q.project_id DESC, q.id", *([id] if id else []))
    for r in rows:
        r["metadata"] = json.loads(r["metadata"])
    return rows
