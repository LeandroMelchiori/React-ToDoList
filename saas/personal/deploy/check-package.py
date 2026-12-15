"""Read the output of docker compose config --format json on stdin."""
import ipaddress
import json
import sys
from urllib.parse import urlsplit


def require(condition, message):
    if not condition:
        raise SystemExit("Preflight: " + message)


config = json.load(sys.stdin)
require(config["name"] == "taskflow-personal", "proyecto inesperado")
services = config["services"]
require(set(services) == {"app", "db"}, "servicios inesperados")
app, db = services["app"], services["db"]
for service in services.values():
    require(service["platform"] == "linux/arm64", "plataforma inesperada")
    require(not service.get("ports") and not service.get("network_mode"), "publicación o red inesperada")
require(set(app["networks"]) == {"edge"} and config["networks"]["edge"]["external"], "red del proxy")
require(set(db["networks"]) == {"database"} and config["networks"]["database"]["internal"], "red PostgreSQL")
require("listen_addresses=" in db["command"] and db["labels"]["traefik.enable"] == "false", "ingreso PostgreSQL")
require(any(v["type"] == "volume" and v["source"] == "data" and v["target"] == "/var/lib/postgresql/data"
            for v in db["volumes"]), "volumen persistente")
env = app["environment"]
labels = app["labels"]
require(env["NODE_ENV"] == "production" and not app.get("command") and not app.get("entrypoint"), "arranque OIDC")
require(env["PGHOST"] == "/var/run/postgresql" and env["PGUSER"] == "taskflow_app", "conexión de aplicación")
require({s["source"] for s in app["secrets"]} == {"app_db_password"}, "secreto de aplicación")
require(all(env.get(k, "").strip() for k in ["OIDC_CLIENT_ID", "OIDC_OWNER_SUB"]), "titular OIDC")
origin, issuer = (urlsplit(env[k]) for k in ["APP_ORIGIN", "OIDC_ISSUER"])
require(all(u.scheme == "https" and u.hostname and not u.username and not u.password for u in [origin, issuer]),
        "HTTPS canónico")
require(labels["traefik.http.routers.taskflow-personal.rule"] == f"Host(`{origin.hostname}`)", "Host del router")
require(labels["traefik.http.routers.taskflow-personal.tls"] == "true", "TLS del router")
require(labels["traefik.http.routers.taskflow-personal.middlewares"] == "taskflow-personal-private", "middleware privado")
ipaddress.IPv4Address(env["TASKFLOW_PROXY_IP"])
ranges = labels["traefik.http.middlewares.taskflow-personal-private.ipallowlist.sourcerange"]
require(all(ipaddress.ip_network(c.strip()).prefixlen > 0 for c in ranges.split(",")), "rango universal")
print("PASS proyecto, ARM64 declarado, persistencia, aislamiento, OIDC y entrada HTTPS")
