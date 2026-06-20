"""Rule evaluation logic for automation triggers and conditions."""

import logging
from datetime import datetime

from database import AutomationRule
from tesla.models import PowerwallStatus

logger = logging.getLogger(__name__)

# Track which rules have been triggered in the current evaluation window
# to prevent repeated firing within the same minute
_recently_triggered: dict[int, datetime] = {}
COOLDOWN_SECONDS = 120  # Minimum seconds between re-triggers of same rule


async def evaluate_rule(
    rule: AutomationRule,
    status: PowerwallStatus,
    now: datetime,
) -> bool:
    """Evaluate if a rule should trigger based on current state.

    Returns True if the rule should fire.
    """
    # Check cooldown
    last = _recently_triggered.get(rule.id)
    if last and (now - last).total_seconds() < COOLDOWN_SECONDS:
        return False

    # Evaluate triggers (compound AND/OR, with legacy single-trigger fallback)
    triggers = _resolve_triggers(rule)
    logic = (getattr(rule, "trigger_logic", None) or "AND").upper()

    if not _evaluate_triggers(triggers, logic, status, now):
        return False

    # Evaluate additional conditions (always AND-only "IF" filter; all must pass)
    if rule.conditions:
        for condition in rule.conditions:
            if not _evaluate_condition(condition, status, now):
                logger.debug("Rule %s: condition not met: %s", rule.name, condition)
                return False

    # Mark as triggered
    _recently_triggered[rule.id] = now

    return True


def _resolve_triggers(rule: AutomationRule) -> list[dict]:
    """Return the rule's trigger list.

    Prefers the compound ``triggers`` list when present; otherwise synthesizes
    a single-element list from the legacy ``trigger_type``/``trigger_config``
    pair so old single-trigger rules behave exactly as before.
    """
    triggers = getattr(rule, "triggers", None)
    if triggers:
        return triggers
    return [{"type": rule.trigger_type, "config": rule.trigger_config or {}}]


def _evaluate_triggers(
    triggers: list[dict],
    logic: str,
    status: PowerwallStatus,
    now: datetime,
) -> bool:
    """Evaluate a list of triggers combined with AND/OR logic.

    AND (default) = every trigger must pass. OR = any trigger passes. An empty
    trigger list never fires.
    """
    if not triggers:
        return False

    results = (
        _evaluate_trigger(t.get("type", ""), t.get("config") or {}, status, now)
        for t in triggers
    )

    if logic == "OR":
        return any(results)
    # Default to AND for any unrecognized logic value.
    return all(results)


def _evaluate_trigger(
    trigger_type: str,
    config: dict,
    status: PowerwallStatus,
    now: datetime,
) -> bool:
    """Evaluate a single trigger."""

    if trigger_type == "time":
        return _check_time_trigger(config, now)
    elif trigger_type == "soc":
        return _check_numeric_trigger(config, status.battery_soc)
    elif trigger_type == "load":
        return _check_numeric_trigger(config, status.home_power)
    elif trigger_type == "solar":
        return _check_numeric_trigger(config, status.solar_power)
    elif trigger_type == "grid_power":
        return _check_numeric_trigger(config, status.grid_power)
    elif trigger_type == "grid_status":
        return status.grid_status == config.get("status")
    elif trigger_type == "battery_power":
        return _check_numeric_trigger(config, status.battery_power)
    elif trigger_type == "grid_clean_pct":
        return _check_grid_clean_trigger(config)
    elif trigger_type == "grid_fossil_pct":
        return _check_grid_fossil_trigger(config)
    else:
        logger.warning("Unknown trigger type: %s", trigger_type)
        return False


def _check_time_trigger(config: dict, now: datetime) -> bool:
    """Check if current time matches a time-based trigger."""
    target_time = config.get("time", "")
    days = config.get("days", [])

    if not target_time:
        return False

    # Parse target time
    try:
        hour, minute = map(int, target_time.split(":"))
    except (ValueError, AttributeError):
        logger.warning("Invalid time format: %s", target_time)
        return False

    # Check day of week (if specified)
    if days:
        day_names = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
        current_day = day_names[now.weekday()]
        if current_day not in days:
            return False

    # Check time (within 1-minute window)
    return now.hour == hour and now.minute == minute


def _check_numeric_trigger(config: dict, actual_value: float) -> bool:
    """Check a numeric comparison trigger (soc, load, solar, etc.)."""
    operator = config.get("operator", "==")
    threshold = config.get("value", 0)

    try:
        threshold = float(threshold)
    except (ValueError, TypeError):
        return False

    if operator == ">=":
        return actual_value >= threshold
    elif operator == "<=":
        return actual_value <= threshold
    elif operator == ">":
        return actual_value > threshold
    elif operator == "<":
        return actual_value < threshold
    elif operator == "==":
        return actual_value == threshold
    elif operator == "!=":
        return actual_value != threshold
    else:
        logger.warning("Unknown operator: %s", operator)
        return False


def _check_grid_clean_trigger(config: dict) -> bool:
    """Check if grid clean energy percentage meets threshold."""
    from services.grid_mix import get_cached_mix
    mix = get_cached_mix()
    if not mix:
        return False
    return _check_numeric_trigger(config, mix.get("clean_pct", 0))


def _check_grid_fossil_trigger(config: dict) -> bool:
    """Check if grid fossil energy percentage meets threshold."""
    from services.grid_mix import get_cached_mix
    mix = get_cached_mix()
    if not mix:
        return False
    return _check_numeric_trigger(config, mix.get("fossil_pct", 0))


def _evaluate_condition(condition: dict, status: PowerwallStatus, now: datetime) -> bool:
    """Evaluate a single condition (same format as triggers)."""
    cond_type = condition.get("type", "")

    if cond_type == "time":
        return _check_time_trigger(condition, now)
    elif cond_type == "soc":
        return _check_numeric_trigger(condition, status.battery_soc)
    elif cond_type == "load":
        return _check_numeric_trigger(condition, status.home_power)
    elif cond_type == "solar":
        return _check_numeric_trigger(condition, status.solar_power)
    elif cond_type == "grid_status":
        return status.grid_status == condition.get("status")
    elif cond_type == "mode":
        return status.operation_mode == condition.get("value")
    elif cond_type == "grid_clean_pct":
        return _check_grid_clean_trigger(condition)
    elif cond_type == "grid_fossil_pct":
        return _check_grid_fossil_trigger(condition)
    else:
        logger.warning("Unknown condition type: %s", cond_type)
        return True  # Unknown conditions pass by default
