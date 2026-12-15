"""Adaptador de prueba. Se inicia exclusivamente desde el runner del laboratorio."""
import hashlib
import json
import secrets
from datetime import date, time
from http.server import BaseHTTPRequestHandler, HTTPServer
from uuid import UUID

from psycopg import sql
from psycopg.types.json import Jsonb


class Problem(Exception):
    def __init__(self, status):
        self.status = status


class Lab(HTTPServer):
    def __init__(self, connection):
        self.db = connection
        self.sessions = {}
        self.after_commit = lambda receipt: True
        super().__init__(("127.0.0.1", 0), Handler)

    def issue_fixture(self, role):
        if role not in ("ana", "bruno"):
            raise ValueError("Actor de prueba desconocido")
        token = secrets.token_urlsafe(32)
        self.sessions[token] = role
        return token

    def execute(self, role, route, data=None, key=None):
        with self.db.transaction():
            self.db.execute(sql.SQL("SET LOCAL ROLE {}").format(sql.Identifier(role)))
            if route == "/changes":
                rows = self.db.execute("SELECT revision,payload FROM sync_changes ORDER BY revision")
                return [{"cursor": rev, "task": value} for rev, value in rows]
            digest = hashlib.sha256(json.dumps([route, data], sort_keys=True).encode()).hexdigest()
            # Serializar recibo y mutación por agenda personal.
            self.db.execute("SELECT revision FROM sync_heads FOR UPDATE").fetchone()
            prior = self.db.execute("SELECT request_hash,response FROM idempotency_records WHERE operation_id=%s", (key,)).fetchone()
            if prior:
                if prior[0] != digest:
                    raise Problem(409)
                return prior[1]
            if route == "/tasks":
                value = {"title": data["title"], "completed": False, "block": None}
                row = self.db.execute("""
                    INSERT INTO calendar_items(calendar_id,client_id,time_zone,content,updated_by)
                    SELECT id,%s,'UTC',%s,lab_actor() FROM calendars RETURNING id,revision
                """, (str(key), Jsonb(value))).fetchone()
            else:
                block = {k: data[k] for k in ("date", "start", "end")}
                row = self.db.execute("""
                    UPDATE calendar_items SET content=jsonb_set(content,'{block}',%s),
                      revision=revision+1,updated_by=lab_actor()
                    WHERE id=%s AND revision=%s RETURNING id,revision,content
                """, (Jsonb(block), data["id"], data["revision"])).fetchone()
                if not row:
                    raise Problem(409)
                value = row[2]
            receipt = {"id": str(row[0]), "revision": row[1], **value}
            cursor = self.db.execute("UPDATE sync_heads SET revision=revision+1 RETURNING revision").fetchone()[0]
            self.db.execute("""
                INSERT INTO sync_changes VALUES(lab_actor(),%s,'item',%s,'upsert',%s,now())
            """, (cursor, row[0], Jsonb(receipt)))
            self.db.execute("""
                INSERT INTO idempotency_records VALUES(lab_actor(),%s,%s,%s,now()+interval '1 day')
            """, (key, digest, Jsonb(receipt)))
            return receipt


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def reply(self, status, value):
        body = json.dumps(value).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def dispatch(self):
        scheme, _, token = self.headers.get("Authorization", "").partition(" ")
        role = self.server.sessions.get(token) if scheme == "Bearer" else None
        if not role:
            raise Problem(401)
        if self.command == "GET" and self.path == "/changes":
            self.reply(200, self.server.execute(role, self.path))
            return
        if self.command != "POST" or self.path not in ("/tasks", "/blocks"):
            raise Problem(404)
        length = int(self.headers.get("Content-Length", "0"))
        if not 1 <= length <= 4096:
            raise Problem(422)
        key = UUID(self.headers.get("Idempotency-Key", ""))
        data = json.loads(self.rfile.read(length))
        if not isinstance(data, dict):
            raise Problem(422)
        if self.path == "/tasks":
            if set(data) != {"title"} or not isinstance(data["title"], str) or not 1 <= len(data["title"].strip()) <= 200:
                raise Problem(422)
        else:
            if set(data) != {"id","revision","date","start","end"} or type(data["revision"]) is not int or data["revision"] < 1:
                raise Problem(422)
            UUID(data["id"])
            date.fromisoformat(data["date"])
            for field in ("start","end"):
                if len(data[field]) != 5 or time.fromisoformat(data[field]).strftime("%H:%M") != data[field]:
                    raise Problem(422)
            if data["start"] >= data["end"]:
                raise Problem(422)
        receipt = self.server.execute(role, self.path, data, key)
        if self.server.after_commit(receipt):
            self.reply(200, receipt)
        else:
            self.close_connection = True

    def handle_request(self):
        try:
            self.dispatch()
        except Problem as error:
            self.reply(error.status, {"status": error.status})
        except (ValueError, TypeError, AttributeError):
            self.reply(422, {"status": 422})

    do_GET = do_POST = handle_request
