"""Inicia exclusivamente una base nueva, ejecuta el recorrido y elimina el clúster."""
import os
import secrets
import socket
import subprocess
import tempfile
from pathlib import Path

import psycopg
from psycopg import sql
from test_flow import verify

HERE = Path(__file__).resolve().parent


def run():
    for name in list(os.environ):
        if name.startswith("PG"):
            del os.environ[name]
    with tempfile.TemporaryDirectory(prefix="taskflow-04-") as directory:
        root = Path(directory)
        data = root / "data"
        pwfile = root / "owner.key"
        owner = secrets.token_urlsafe(32)
        pwfile.write_text(owner)
        pwfile.chmod(0o600)
        with socket.socket() as probe:
            probe.bind(("127.0.0.1", 0))
            port = probe.getsockname()[1]
        subprocess.run(["initdb","-D",data,"-U","lab_owner","--no-locale","--encoding=UTF8",
                        "--auth-local=reject","--auth-host=scram-sha-256",f"--pwfile={pwfile}"],
                       check=True, stdout=subprocess.DEVNULL)
        ctl = ["pg_ctl","-D",data]
        options = f"-p {port} -k '' -c listen_addresses=127.0.0.1"
        subprocess.run([*ctl,"-l",root/"pg.log","-o",options,"-w","start"],check=True)
        try:
            args = dict(host="127.0.0.1",port=port,dbname="postgres",connect_timeout=5)
            password = secrets.token_urlsafe(32)
            with psycopg.connect(**args,user="lab_owner",password=owner,autocommit=True) as admin:
                admin.execute((HERE/"../../docs/backend/schema.sql").read_text())
                admin.execute((HERE/"../saas-03c/fixture.sql").read_text())
                admin.execute(sql.SQL("CREATE ROLE lab_pool LOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS PASSWORD {}").format(sql.Literal(password)))
                admin.execute("GRANT ana, bruno TO lab_pool")
                print("PostgreSQL", admin.execute("SHOW server_version").fetchone()[0])
            with psycopg.connect(**args,user="lab_pool",password=password,autocommit=True) as connection:
                for role in ("ana","bruno"):
                    with connection.transaction():
                        connection.execute(sql.SQL("SET LOCAL ROLE {}").format(sql.Identifier(role)))
                        assert connection.execute("SELECT current_user,row_security_active('calendar_items')").fetchone() == (role,True)
                verify(connection)
        finally:
            subprocess.run([*ctl,"-m","immediate","-w","stop"],check=True)


if __name__ == "__main__":
    run()
