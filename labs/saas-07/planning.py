"""Agenda sintética y confirmación transaccional sobre el adaptador de #15."""
from uuid import UUID, uuid4
from psycopg import sql
from adapter import Lab, Problem

DAYS = ('2026-12-15', '2026-12-16')
# 09–12 UTC ambos días. El martes tiene un bloque y un evento.
FIXTURE = [
    {'kind':'block','date':DAYS[0],'start':540,'end':570},
    {'kind':'event','date':DAYS[0],'start':600,'end':630},
    {'kind':'deadline','date':DAYS[0],'at':585},
]


def minute(value):
    h, m = map(int, value.split(':'))
    return 60*h + m


def clock(value):
    return f'{value//60:02}:{value%60:02}'


class Planner(Lab):
    def __init__(self, connection):
        super().__init__(connection)
        self.offers = {}

    def available(self, item, duration, deadline):
        occupied = {day: [] for day in DAYS}
        for entry in FIXTURE:
            if entry['kind'] in ('event', 'block'):
                occupied[entry['date']].append((entry['start'],entry['end']))
        for (block,) in self.db.execute("""
            SELECT content->'block' FROM calendar_items
            WHERE id <> %s AND deleted_at IS NULL AND content->>'block' IS NOT NULL
        """, (item,)):
            if block['date'] in occupied:
                occupied[block['date']].append((minute(block['start']),minute(block['end'])))
        slots = []
        for day in DAYS:
            if day > deadline:
                continue
            for start in range(540, 721-duration, 30):
                end = start + duration
                if all(end <= a or b <= start for a,b in occupied[day]):
                    slots.append({'date':day,'start':clock(start),'end':clock(end)})
        return slots

    def plan(self, token, path, data):
        role = self.sessions.get(token)
        if not role:
            raise Problem(401)
        with self.db.transaction():
            self.db.execute(sql.SQL('SET LOCAL ROLE {}').format(sql.Identifier(role)))
            if path == '/suggest':
                if set(data) != {'id','duration','deadline'}:
                    raise Problem(422)
                item, duration, deadline = UUID(data['id']), data['duration'], data['deadline']
                if type(duration) is not int or duration not in (30,60,90,120) or deadline not in DAYS:
                    raise Problem(422)
                row = self.db.execute("SELECT revision FROM calendar_items WHERE id=%s AND deleted_at IS NULL AND content->>'completed'='false'",(item,)).fetchone()
                if not row:
                    raise Problem(409)
                result = []
                for block in self.available(item,duration,deadline)[:3]:
                    key = uuid4()
                    self.offers[key] = (token,item,row[0],duration,deadline,block)
                    result.append(dict(block,offer=str(key),reason=f'{duration} min libres en tu franja 09:00–12:00 UTC, antes del límite del {deadline}.'))
                return result
            if set(data) != {'offer'}:
                raise Problem(422)
            key = UUID(data['offer'])
            offer = self.offers.get(key)
            if not offer or offer[0] != token:
                raise Problem(409)
            _,item,revision,duration,deadline,block = offer
            self.db.execute("SELECT revision FROM sync_heads FOR UPDATE").fetchone()
            prior = self.db.execute("SELECT response FROM idempotency_records WHERE operation_id=%s",(key,)).fetchone()
            if prior:
                return prior[0]
            if block not in self.available(item,duration,deadline):
                raise Problem(409)
            return super().execute(role,'/blocks',dict(block,id=str(item),revision=revision),key)
