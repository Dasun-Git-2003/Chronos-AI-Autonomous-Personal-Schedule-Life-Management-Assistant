"""Typed LangGraph state definitions for Chronos AI workflows."""

from typing import Any, Literal, TypedDict


class ChronosAgentState(TypedDict, total=False):
    execution_id: str
    workflow_name: str
    user_id: str
    conversation_id: str | None
    timezone: str
    current_time_utc: str
    user_message: str
    intent: str
    missing_info_question: str | None
    memories: list[dict[str, Any]]
    calendar_events: list[dict[str, Any]]
    tasks: list[dict[str, Any]]
    special_events: list[dict[str, Any]]
    proposed_tool_calls: list[dict[str, Any]]
    pending_approval: dict[str, Any] | None
    approval_status: Literal["not_required", "pending", "approved", "rejected"]
    tool_results: list[dict[str, Any]]
    draft_plan: dict[str, Any] | None
    validation_errors: list[str]
    repair_attempts: int
    assistant_response: str
    structured_cards: list[dict[str, Any]]
    recommendations: list[str]
    email_result: dict[str, Any] | None
    error: str | None
