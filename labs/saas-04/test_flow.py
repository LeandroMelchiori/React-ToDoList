"""Ejecutar mediante run.py con una conexión ordinaria al clúster recién creado."""
import json
from http.client import HTTPConnection, RemoteDisconnected
from threading import Thread
from unittest import TestCase
from uuid import uuid4

from adapter import Lab


def verify(db):
    check = TestCase()
    server = Lab(db)
    thread = Thread(target=server.serve_forever)
    thread.start()
    try:
        def client(role):
            token = server.issue_fixture(role) if role else "sin-sesion"

            def request(route, data=None, key=None):
                conn = HTTPConnection(*server.server_address, timeout=5)
                headers = {"Authorization": "Bearer " + token}
                if key:
                    headers["Idempotency-Key"] = key
                try:
                    conn.request("GET" if data is None else "POST", route,
                                 json.dumps(data) if data is not None else None, headers)
                    response = conn.getresponse()
                    return response.status, json.load(response)
                finally:
                    conn.close()
            return request

        phone, desktop, bruno = client("ana"), client("ana"), client("bruno")
        pid = db.info.backend_pid
        check.assertEqual(client(None)("/changes")[0], 401)
        check.assertEqual(phone("/tasks", {"title":"Muestra", "actor":"bruno"}, str(uuid4()))[0], 422)
        key = str(uuid4())
        payload = {"title":"Preparar muestra"}
        lost = []
        def drop_once(receipt):
            lost.append(receipt)
            return False
        server.after_commit = drop_once
        with check.assertRaises(RemoteDisconnected):
            phone("/tasks", payload, key)
        server.after_commit = lambda receipt: True
        status, created = phone("/tasks", payload, key)
        check.assertEqual((status, created), (200, lost[0]))
        check.assertEqual(desktop("/changes"), (200,[{"cursor":1,"task":created}]))
        check.assertEqual(bruno("/changes"), (200,[]))
        check.assertEqual(phone("/tasks", {"title":"Otro contenido"}, key)[0], 409)
        block = {"id":created["id"], "revision":1, "date":"2026-12-16","start":"09:00","end":"09:30"}
        check.assertEqual(bruno("/blocks", block, str(uuid4()))[0], 409)
        check.assertEqual(bruno("/changes"), (200,[]))
        reservation = str(uuid4())
        status, reserved = phone("/blocks", block, reservation)
        check.assertEqual(status, 200)
        check.assertEqual(reserved, {**created, "revision":2, "block":{k:block[k] for k in ("date","start","end")}})
        check.assertFalse(reserved["completed"])
        check.assertEqual(phone("/blocks", block, reservation), (200,reserved))
        check.assertEqual(phone("/tasks", payload, key), (200,created))
        status, own = bruno("/tasks", {"title":"Pedido ficticio"}, key)
        check.assertEqual(status, 200)
        check.assertNotEqual(own["id"],created["id"])
        check.assertEqual(desktop("/changes"), (200,[{"cursor":1,"task":created},{"cursor":2,"task":reserved}]))
        check.assertEqual(bruno("/changes"), (200,[{"cursor":1,"task":own}]))
        check.assertEqual(db.info.backend_pid,pid)
        check.assertEqual(db.execute("SELECT current_user").fetchone()[0],"lab_pool")
        print("OK: tres sesiones, lectura y escritura aisladas, reserva pendiente, acuse perdido y replay en un único backend SQL")
    finally:
        server.shutdown()
        thread.join()
        server.server_close()
