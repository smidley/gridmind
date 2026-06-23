"""Shared timezone helpers.

Datetimes are stored in the database as *naive UTC* (see
``datetime.utcnow()`` in ``tesla/commands.py`` and the ``DateTime`` column
defaults in ``database.py``). That storage convention is correct and must not
change. What was broken (issue #57) is that several callers also used
``datetime.utcnow()`` / ``date.today()`` to derive day boundaries and query
windows that are *meant* to be local — so daily summaries rolled over at UTC
midnight and log times appeared hours off.

These helpers centralize the conversion between the user's configured local
timezone and the naive-UTC values we store, so there is a single, correct
implementation. They mirror the cloud backend's ``_local_now`` pattern in
``app/services/ev_tou_enforcer.py``.
"""

from datetime import datetime
from zoneinfo import ZoneInfo

# Fallback used when the user hasn't configured a timezone (or configured an
# invalid one). Matches the fallback already used across the codebase
# (optimizer, routes_history, ev_tou_enforcer).
_DEFAULT_TZ = "America/New_York"

_UTC = ZoneInfo("UTC")


def _resolve_tz(tz_name: str | None) -> ZoneInfo:
    """Resolve a timezone name to a ZoneInfo, falling back to the default."""
    try:
        return ZoneInfo(tz_name) if tz_name else ZoneInfo(_DEFAULT_TZ)
    except Exception:
        return ZoneInfo(_DEFAULT_TZ)


def get_local_now(tz_name: str | None) -> datetime:
    """Return the current time as a timezone-aware datetime in ``tz_name``.

    Falls back to a sane default timezone when ``tz_name`` is missing or
    invalid, so callers never have to guard against bad config.
    """
    return datetime.now(_resolve_tz(tz_name))


def local_now_to_utc_naive(tz_name: str | None) -> datetime:
    """Current instant as a *naive UTC* datetime (for DB comparisons).

    Equivalent to ``datetime.utcnow()`` but routed through the same code path
    as the rest of these helpers. The value is identical to ``utcnow()`` — it
    exists so query windows anchored on "now" read consistently alongside the
    local-anchored boundaries below.
    """
    return get_local_now(tz_name).astimezone(_UTC).replace(tzinfo=None)


def local_start_of_day_utc_naive(tz_name: str | None) -> datetime:
    """Naive-UTC instant corresponding to *local* midnight (start of today).

    Used to bound "today" queries: we want the day boundary in the user's
    timezone, then expressed as naive UTC to compare against stored timestamps.
    """
    local_now = get_local_now(tz_name)
    midnight_local = local_now.replace(hour=0, minute=0, second=0, microsecond=0)
    return midnight_local.astimezone(_UTC).replace(tzinfo=None)


def to_local(dt: datetime | None, tz_name: str | None) -> datetime | None:
    """Convert a stored *naive-UTC* datetime to the user's local timezone.

    For DISPLAY only — does not change what is stored. A naive ``dt`` is
    assumed to be UTC (our storage convention); a tz-aware ``dt`` is converted
    as-is. Returns ``None`` when ``dt`` is ``None``.
    """
    if dt is None:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=_UTC)
    return dt.astimezone(_resolve_tz(tz_name))
