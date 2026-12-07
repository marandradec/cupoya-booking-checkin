# //COMÚN (transversal): manejo de fechas. En la base todo se guarda como instante UTC;
# la fecha/hora que ve el usuario se interpreta en la zona horaria configurada (Guayaquil).
from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

from app.configuracion import obtener_configuracion


def ahora_utc() -> datetime:
    return datetime.now(timezone.utc)


def zona_local() -> ZoneInfo:
    return ZoneInfo(obtener_configuracion().zona_horaria)


def a_local(instante: datetime) -> datetime:
    return instante.astimezone(zona_local())


def combinar_fecha_hora(fecha: date, hora: time) -> datetime:
    return datetime.combine(fecha, hora.replace(tzinfo=None), tzinfo=zona_local())


def inicio_del_dia_local(fecha: date) -> datetime:
    return datetime.combine(fecha, time.min, tzinfo=zona_local())


def inicio_del_dia_siguiente_local(fecha: date) -> datetime:
    return inicio_del_dia_local(fecha + timedelta(days=1))
