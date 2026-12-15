"""Rehearse personal agenda recovery in fresh, isolated PostgreSQL clusters."""
import argparse
from contextlib import ExitStack
import hashlib
import json
import os
from pathlib import Path
import secrets
import socket
import subprocess
import tempfile

parser = argparse.ArgumentParser()
parser.add_argument("--pg-bin", type=Path, required=True, help="directorio con initdb y pg_ctl")
parser.add_argument("--previous-app", type=Path, help="checkout confiable de saas/personal compilado para rollback")
args = parser.parse_args()
pg_bin = args.pg_bin.resolve()
app = Path(__file__).resolve().parents[1]
fixture_owner = '["fixture.invalid","persona"]'
safe_env = {k: v for k, v in os.environ.items() if not k.startswith("PG")}


def run(*argv, env=None, **kwargs):
    return subprocess.run(argv, cwd=app, env=env or safe_env, check=True, **kwargs)


def cluster(root, label, cleanup):
    data = root / label
    pwfile = root / (label + ".pw")
    pwfile.write_text(secrets.token_hex(32))
    run(pg_bin / "initdb", "-D", data, "-U", "fixture", "--locale=C",
        "--auth=scram-sha-256", f"--pwfile={pwfile}", stdout=subprocess.DEVNULL)
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    # Older builds use libpq password-file format. Both files contain test data only.
    pgpass = root / (label + ".pgpass")
    pgpass.write_text(f"127.0.0.1:{port}:postgres:fixture:{pwfile.read_text()}\n")
    params = [pg_bin / "pg_ctl", "-D", data, "-w"]
    def start():
        run(*params, "-l", root / (label + ".log"), "-o",
            f"-h 127.0.0.1 -k '' -p {port}", "start")
    def stop():
        run(*params, "-m", "fast", "stop")
    start()
    def finish():
        status = subprocess.run([*params, "status"], stdout=subprocess.DEVNULL)
        if status.returncode == 0:
            stop()
        elif status.returncode != 3:
            raise RuntimeError(f"Estado inesperado del clúster {label}")
    cleanup.callback(finish)
    env = dict(safe_env, PGHOST="127.0.0.1", PGPORT=str(port), PGUSER="fixture",
               PGDATABASE="postgres", PGPASSWORD_FILE=str(pwfile), PGPASSFILE=str(pgpass))
    return env, stop, start


def check_release(directory, env):
    # Run the normal HTTP data handler against this disposable DB only.
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    subprocess.run(["node", "--input-type=module", "-e", """
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {start} from './server.mjs';
const token=randomUUID(), allowed={issuer:'fixture.invalid',subject:'persona'};
const port=Number(process.argv[1]);
const stop=await start({port,allowed,
  verifySession:req=>req.headers.authorization==='Bearer '+token ? allowed : null});
try {
  const response=await fetch('http://127.0.0.1:'+port+'/api/read',{headers:{authorization:'Bearer '+token}});
  assert.equal(response.status,200);
  const {tasks:[task]}=await response.json();
  assert.equal(task.text,'Ensayo de recuperación');
  assert.equal(task.completed,false);
  assert.equal(task.timeBlocks.length,1);
} finally { await stop(); }
""", str(port)], cwd=directory, env=dict(env, NODE_ENV="development"), check=True)


os.umask(0o077)
with tempfile.TemporaryDirectory(prefix="taskflow-recovery-") as tmp, ExitStack() as cleanup:
    root = Path(tmp)
    source, stop_source, start_source = cluster(root, "source", cleanup)
    target, _, _ = cluster(root, "target", cleanup)
    run("node", "--input-type=module", "-e", """
import {openPool,init,operate} from './store.mjs';
const pool=openPool(), owner=process.argv[1];
try {
  await init(pool);
  const id=await operate(pool,owner,'create',['Ensayo de recuperación']);
  const {lastDay}=await operate(pool,owner,'read',[]);
  const request={duration:30,deadline:lastDay};
  const [slot]=await operate(pool,owner,'suggest',[id,request]);
  await operate(pool,owner,'reserve',[id,request,slot]);
} finally { await pool.end(); }
""", fixture_owner, env=source)
    def backup(env, action, file):
        run("node", "backup.mjs", action, file, env=env)
    exported = root / "original.json"
    backup(source, "save", exported)
    if args.previous_app:
        check_release(app, source)
    stop_source()
    backup(target, "restore", exported)
    recovered = root / "restored.json"
    backup(target, "save", recovered)
    if recovered.read_bytes() != exported.read_bytes():
        raise RuntimeError("La restauración difiere del origen")
    [row] = json.loads(recovered.read_bytes())["rows"]
    [task] = row["tasks"]
    if not (row["owner"] == fixture_owner and task["text"] == "Ensayo de recuperación"
            and task["completed"] is False and len(task["timeBlocks"]) == 1):
        raise RuntimeError("La tarea pendiente y su reserva deben sobrevivir")
    start_source()
    if args.previous_app:
        check_release(args.previous_app.resolve(), source)
        check_release(app, target)
        print("PASS cambio de versión, API anterior y destino independiente disponible")
    reopened = root / "reopened.json"
    backup(source, "save", reopened)
    if reopened.read_bytes() != exported.read_bytes():
        raise RuntimeError("El ensayo alteró el origen")
    print("PASS origen parado, recuperación independiente y reapertura del origen; SHA-256",
          hashlib.sha256(recovered.read_bytes()).hexdigest())
