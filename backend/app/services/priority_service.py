"""Transparent deterministic task priority scoring engine."""

from datetime import datetime, timezone

PRIORITY_BASE_WEIGHTS = {
    "Critical": 85.0,
    "High": 68.0,
    "Medium": 48.0,
    "Low": 25.0,
}


def compute_priority_score(
    priority: str,
    deadline: datetime | None,
    estimated_duration_minutes: int,
    status: str,
    dependency_count: int = 0,
    postponed_count: int = 0,
    now_utc: datetime | None = None,
) -> tuple[float, str]:
    """
    Calculate a transparent 0-100 priority score and recommended classification.

    Factors:
    - Declared priority weight (25 - 85)
    - Deadline proximity / overdue boost (up to +30)
    - Dependency blocking / postponed penalty (up to +10)
    - Duration sanity adjustment (-3 to +5)
    """
    ref = now_utc or datetime.now(timezone.utc)
    score = PRIORITY_BASE_WEIGHTS.get(priority, 48.0)

    if deadline is not None:
        dl = deadline if deadline.tzinfo else deadline.replace(tzinfo=timezone.utc)
        hours_remaining = (dl - ref).total_seconds() / 3600.0
        if hours_remaining < 0 or status == "Overdue":
            score += 25.0
        elif hours_remaining <= 12:
            score += 20.0
        elif hours_remaining <= 24:
            score += 15.0
        elif hours_remaining <= 72:
            score += 10.0
        elif hours_remaining <= 168:
            score += 5.0

    score += min(postponed_count * 3.0, 9.0)
    score += min(dependency_count * 2.0, 6.0)

    if estimated_duration_minutes <= 25:
        score += 3.0  # Quick-win boost
    elif estimated_duration_minutes >= 180:
        score += 4.0  # Deep work needs earlier reservation

    clamped = round(max(0.0, min(100.0, score)), 2)
    if clamped >= 85.0:
        label = "Critical"
    elif clamped >= 65.0:
        label = "High"
    elif clamped >= 40.0:
        label = "Medium"
    else:
        label = "Low"
    return clamped, label
