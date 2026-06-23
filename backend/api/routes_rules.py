"""API routes for automation rules CRUD."""

from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select, delete
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db, AutomationRule, RuleExecutionLog
from services import setup_store
from services.datetime_utils import to_local

router = APIRouter(prefix="/api/rules", tags=["rules"])


# --- Request/Response Models ---


class RuleCreate(BaseModel):
    name: str
    description: Optional[str] = None
    enabled: bool = True
    priority: int = 0
    # Legacy single trigger — still accepted. Optional now that triggers[] exists,
    # but at least one of (trigger_type, triggers) must be supplied.
    trigger_type: Optional[str] = None
    trigger_config: Optional[dict] = None
    # Compound triggers (#55): list of {"type", "config"} combined via trigger_logic.
    triggers: Optional[list[dict]] = None
    trigger_logic: str = "AND"
    conditions: Optional[list[dict]] = None
    actions: list[dict]
    one_shot: bool = False


class RuleUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    enabled: Optional[bool] = None
    priority: Optional[int] = None
    trigger_type: Optional[str] = None
    trigger_config: Optional[dict] = None
    triggers: Optional[list[dict]] = None
    trigger_logic: Optional[str] = None
    conditions: Optional[list[dict]] = None
    actions: Optional[list[dict]] = None
    one_shot: Optional[bool] = None


class RuleResponse(BaseModel):
    id: int
    name: str
    description: Optional[str]
    enabled: bool
    priority: int
    trigger_type: str
    trigger_config: dict
    triggers: Optional[list[dict]]
    trigger_logic: str
    conditions: Optional[list[dict]]
    actions: list[dict]
    one_shot: bool
    last_triggered: Optional[datetime]
    trigger_count: int
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


def _serialize_rule(rule: AutomationRule) -> dict:
    """Serialize a rule for the API, synthesizing triggers[] from the legacy
    single-trigger pair when the compound list is absent (back-compat)."""
    triggers = rule.triggers
    if not triggers:
        triggers = [{"type": rule.trigger_type, "config": rule.trigger_config or {}}]
    return {
        "id": rule.id,
        "name": rule.name,
        "description": rule.description,
        "enabled": rule.enabled,
        "priority": rule.priority,
        "trigger_type": rule.trigger_type,
        "trigger_config": rule.trigger_config,
        "triggers": triggers,
        "trigger_logic": (rule.trigger_logic or "AND"),
        "conditions": rule.conditions,
        "actions": rule.actions,
        "one_shot": rule.one_shot,
        "last_triggered": rule.last_triggered,
        "trigger_count": rule.trigger_count,
        "created_at": rule.created_at,
        "updated_at": rule.updated_at,
    }


def _normalize_triggers(
    trigger_type: Optional[str],
    trigger_config: Optional[dict],
    triggers: Optional[list[dict]],
) -> tuple[str, dict, Optional[list[dict]]]:
    """Reconcile the legacy single-trigger fields with the compound triggers[]
    list so both are persisted consistently.

    Returns (trigger_type, trigger_config, triggers) where the legacy pair is
    always populated (mirrors the first trigger) and triggers[] is normalized.
    """
    if triggers:
        first = triggers[0] or {}
        legacy_type = trigger_type or first.get("type", "")
        legacy_config = trigger_config if trigger_config is not None else (first.get("config") or {})
        return legacy_type, legacy_config, triggers
    # No compound list — keep legacy single trigger only.
    return (trigger_type or ""), (trigger_config or {}), None


# --- Endpoints ---


@router.get("", response_model=list[RuleResponse])
async def list_rules(db: AsyncSession = Depends(get_db)):
    """List all automation rules."""
    result = await db.execute(
        select(AutomationRule).order_by(AutomationRule.priority.desc())
    )
    return [_serialize_rule(r) for r in result.scalars().all()]


@router.get("/{rule_id}", response_model=RuleResponse)
async def get_rule(rule_id: int, db: AsyncSession = Depends(get_db)):
    """Get a single automation rule."""
    rule = await db.get(AutomationRule, rule_id)
    if not rule:
        raise HTTPException(status_code=404, detail="Rule not found")
    return _serialize_rule(rule)


@router.post("", response_model=RuleResponse, status_code=201)
async def create_rule(data: RuleCreate, db: AsyncSession = Depends(get_db)):
    """Create a new automation rule."""
    trigger_type, trigger_config, triggers = _normalize_triggers(
        data.trigger_type, data.trigger_config, data.triggers
    )
    _validate_rule(trigger_type, trigger_config, triggers, data.actions)

    rule = AutomationRule(
        name=data.name,
        description=data.description,
        enabled=data.enabled,
        priority=data.priority,
        trigger_type=trigger_type,
        trigger_config=trigger_config,
        triggers=triggers,
        trigger_logic=(data.trigger_logic or "AND").upper(),
        conditions=data.conditions,
        actions=data.actions,
        one_shot=data.one_shot,
    )
    db.add(rule)
    await db.commit()
    await db.refresh(rule)
    return _serialize_rule(rule)


@router.put("/{rule_id}", response_model=RuleResponse)
async def update_rule(rule_id: int, data: RuleUpdate, db: AsyncSession = Depends(get_db)):
    """Update an existing automation rule."""
    rule = await db.get(AutomationRule, rule_id)
    if not rule:
        raise HTTPException(status_code=404, detail="Rule not found")

    update_data = data.model_dump(exclude_unset=True)

    # If triggers[] is being set/changed, keep the legacy single-trigger pair in
    # sync (mirror the first trigger) so old readers and the engine fallback agree.
    if "triggers" in update_data:
        trigger_type, trigger_config, triggers = _normalize_triggers(
            update_data.get("trigger_type", rule.trigger_type),
            update_data.get("trigger_config", rule.trigger_config),
            update_data.get("triggers"),
        )
        update_data["trigger_type"] = trigger_type
        update_data["trigger_config"] = trigger_config
        update_data["triggers"] = triggers

    if "trigger_logic" in update_data and update_data["trigger_logic"]:
        update_data["trigger_logic"] = update_data["trigger_logic"].upper()

    for field, value in update_data.items():
        setattr(rule, field, value)

    rule.updated_at = datetime.utcnow()
    await db.commit()
    await db.refresh(rule)
    return _serialize_rule(rule)


@router.delete("/{rule_id}")
async def delete_rule(rule_id: int, db: AsyncSession = Depends(get_db)):
    """Delete an automation rule."""
    rule = await db.get(AutomationRule, rule_id)
    if not rule:
        raise HTTPException(status_code=404, detail="Rule not found")

    await db.delete(rule)
    await db.commit()
    return {"deleted": True}


@router.post("/{rule_id}/toggle")
async def toggle_rule(rule_id: int, db: AsyncSession = Depends(get_db)):
    """Toggle a rule's enabled state."""
    rule = await db.get(AutomationRule, rule_id)
    if not rule:
        raise HTTPException(status_code=404, detail="Rule not found")

    rule.enabled = not rule.enabled
    rule.updated_at = datetime.utcnow()
    await db.commit()
    return {"id": rule.id, "enabled": rule.enabled}


# --- Execution Log ---


@router.get("/log/recent")
async def recent_executions(limit: int = 50, db: AsyncSession = Depends(get_db)):
    """Get recent rule execution log entries."""
    result = await db.execute(
        select(RuleExecutionLog)
        .order_by(RuleExecutionLog.timestamp.desc())
        .limit(limit)
    )
    logs = result.scalars().all()
    # log.timestamp is stored as naive UTC; convert to the user's local time
    # for display so automation logs don't appear hours off (issue #57). The
    # stored value is unchanged.
    tz_name = setup_store.get_timezone()
    return [
        {
            "id": log.id,
            "timestamp": to_local(log.timestamp, tz_name).isoformat(),
            "rule_id": log.rule_id,
            "rule_name": log.rule_name,
            "trigger_type": log.trigger_type,
            "actions_executed": log.actions_executed,
            "success": log.success,
            "error_message": log.error_message,
        }
        for log in logs
    ]


# --- Validation ---

VALID_TRIGGER_TYPES = {"time", "soc", "load", "solar", "grid_power", "grid_status", "battery_power"}
VALID_ACTION_TYPES = {"set_mode", "set_reserve", "set_storm_mode", "set_grid_charging", "set_export_rule", "notify"}


def _validate_rule(
    trigger_type: str,
    trigger_config: dict,
    triggers: Optional[list[dict]],
    actions: list[dict],
):
    """Validate rule configuration."""
    # Validate the compound trigger list when present, otherwise the legacy
    # single trigger. Each trigger's type must be a known trigger type.
    if triggers:
        if not isinstance(triggers, list) or len(triggers) == 0:
            raise HTTPException(status_code=400, detail="triggers must be a non-empty list")
        for t in triggers:
            ttype = (t or {}).get("type")
            if ttype not in VALID_TRIGGER_TYPES:
                raise HTTPException(
                    status_code=400,
                    detail=f"Invalid trigger type: {ttype}. Valid: {VALID_TRIGGER_TYPES}",
                )
    elif trigger_type not in VALID_TRIGGER_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid trigger type: {trigger_type}. Valid: {VALID_TRIGGER_TYPES}",
        )

    for action in actions:
        if action.get("type") not in VALID_ACTION_TYPES:
            raise HTTPException(
                status_code=400,
                detail=f"Invalid action type: {action.get('type')}. Valid: {VALID_ACTION_TYPES}",
            )
