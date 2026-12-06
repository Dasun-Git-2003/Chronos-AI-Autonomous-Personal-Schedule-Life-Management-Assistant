"""
Development seed script with FICTIONAL sample data for Chronos AI (MongoDB).
All names, dates, and @example.com addresses are strictly fictional.
Never sends live emails.
"""

from datetime import UTC, datetime, timedelta
from pathlib import Path
import sys

BACKEND_DIR = Path(__file__).resolve().parent.parent / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.database.mongo import ensure_mongo_indexes, get_mongo_db, new_id  # noqa: E402
from app.services.auth_service import (  # noqa: E402
    authenticate_or_create_user,
    ensure_admin_user,
)
from app.services.planning_service import generate_daily_plan  # noqa: E402
from app.services.priority_service import compute_priority_score  # noqa: E402


def seed_sample_data() -> None:
    db = get_mongo_db()
    ensure_mongo_indexes(db)
    admin = ensure_admin_user(db)
    if admin:
        print(f"Ensured fixed admin user in MongoDB: {admin.email} (role={admin.role})")

    user, _ = authenticate_or_create_user(
        db,
        email="alex.mercer@example.com",
        full_name="Alex Mercer (Fictional Demo)",
        timezone_name="Asia/Colombo",
    )

    if db["tasks"].find_one({"user_id": user.id}):
        print("MongoDB sample data already exists for demo user.")
        return

    categories = {c["name"]: c["id"] for c in db["categories"].find({"user_id": user.id})}
    now = datetime.now(UTC)
    today = now.date()

    # 15 Sample Tasks (fictional)
    sample_tasks = [
        ("Complete Computer Vision Assignment", "Education", "Critical", 90, 6, "Pending"),
        ("Prepare Weekly Architecture Review Slides", "Work", "High", 60, 12, "Scheduled"),
        ("Refactor FastAPI Auth Dependency", "Projects", "High", 45, 24, "In Progress"),
        ("Submit Monthly Expense Report", "Finance", "High", 30, -4, "Overdue"),
        ("30-Minute HIIT Cardio Session", "Fitness", "Medium", 30, 18, "Pending"),
        ("Book Annual Dental Checkup", "Health", "Medium", 15, 72, "Pending"),
        ("Call Parents to Plan Holiday Dinner", "Family", "Medium", 20, 36, "Pending"),
        ("Read Chapter 5 of Designing Data-Intensive Apps", "Education", "Medium", 60, 48, "Pending"),
        ("Organize Cloud Storage & Backups", "Personal", "Low", 40, 120, "Pending"),
        ("Draft Chronos AI Demo Script", "Projects", "High", 50, 30, "Pending"),
        ("Review Pull Requests for Core API", "Work", "High", 35, 10, "Completed"),
        ("Pay Fiber Internet Bill", "Finance", "High", 15, 20, "Completed"),
        ("Evening Mindfulness Walk", "Health", "Low", 25, 14, "Completed"),
        ("Update Resume & Portfolio Links", "Personal", "Medium", 45, 96, "Pending"),
        ("Order Gift for Upcoming Anniversary", "Family", "High", 30, 40, "Pending"),
    ]

    for title, cat_name, prio, dur, dl_hours, st in sample_tasks:
        dl = now + timedelta(hours=dl_hours)
        score, _ = compute_priority_score(prio, dl, dur, st, now_utc=now)
        tid = new_id()
        db["tasks"].insert_one(
            {
                "_id": tid,
                "id": tid,
                "user_id": user.id,
                "title": title,
                "description": f"Fictional sample task in {cat_name}",
                "category_id": categories.get(cat_name),
                "priority": prio,
                "priority_score": score,
                "status": st,
                "deadline": dl,
                "estimated_duration_minutes": dur,
                "actual_duration_minutes": dur if st == "Completed" else None,
                "scheduled_start": None,
                "scheduled_end": None,
                "recurrence_rule": None,
                "parent_task_id": None,
                "completed_at": now - timedelta(hours=2) if st == "Completed" else None,
                "postponed_count": 0,
                "created_at": now,
                "updated_at": now,
            }
        )

    # 10 Calendar Events (fictional)
    base_day = datetime(today.year, today.month, today.day, 3, 30, tzinfo=UTC)
    cal_specs = [
        ("Morning Standup (Fictional)", 0, 0.5, "Work"),
        ("Computer Vision Lecture", 2, 1.5, "Education"),
        ("Product Design Sync", 5, 1.0, "Work"),
        ("Gym Strength Training", 12, 1.0, "Fitness"),
        ("Mentor 1:1 Check-in", 25, 0.75, "Work"),
        ("Study Group Session", 28, 1.5, "Education"),
        ("Dentist Consultation", 49, 1.0, "Health"),
        ("Sprint Planning", 53, 1.5, "Work"),
        ("Family Dinner", 76, 2.0, "Family"),
        ("Weekly Retrospective", 101, 1.0, "Work"),
    ]
    for title, offset_h, dur_h, cat in cal_specs:
        s = base_day + timedelta(hours=offset_h)
        e = s + timedelta(hours=dur_h)
        cid = new_id()
        db["calendar_events"].insert_one(
            {
                "_id": cid,
                "id": cid,
                "user_id": user.id,
                "title": title,
                "description": "Fictional development calendar event",
                "start_time": s,
                "end_time": e,
                "all_day": False,
                "location": None,
                "source": "internal",
                "external_event_id": None,
                "recurrence_rule": None,
                "sync_status": "local",
                "category": cat,
                "created_at": now,
                "updated_at": now,
            }
        )

    # 5 Contacts (fictional)
    contacts_data = [
        ("Nimali Mercer (Fictional)", "Mother", "1972-03-12", "nimali.mercer@example.com", "Gardening, Classical Music"),
        ("Rohan Silva (Fictional)", "Best Friend", "1996-07-24", "rohan.silva@example.com", "Photography, Robotics"),
        ("Maya Lin (Fictional)", "Colleague", "1994-11-08", "maya.lin@example.com", "UI Design, Coffee"),
        ("Devon Perera (Fictional)", "Brother", "2000-02-29", "devon.perera@example.com", "Chess, Cycling"),
        ("Elena Gomez (Fictional)", "Partner", "1997-09-15", "elena.gomez@example.com", "Travel, Sci-Fi Books"),
    ]
    contact_ids = []
    for name, rel, bday, email, interests in contacts_data:
        cid = new_id()
        db["contacts"].insert_one(
            {
                "_id": cid,
                "id": cid,
                "user_id": user.id,
                "name": name,
                "relationship": rel,
                "birthday": bday,
                "email": email,
                "interests": interests,
                "notes": "Fictional seed contact",
                "created_at": now,
                "updated_at": now,
            }
        )
        contact_ids.append(cid)

    # 5 Birthdays + 3 Anniversaries (fictional)
    soon = today + timedelta(days=5)
    special_specs = [
        ("Mother's Birthday", "birthday", "Nimali Mercer", "Mother", "1972-03-12", 1972, contact_ids[0]),
        ("Rohan's Birthday", "birthday", "Rohan Silva", "Best Friend", "1996-07-24", 1996, contact_ids[1]),
        ("Maya's Birthday", "birthday", "Maya Lin", "Colleague", "1994-11-08", 1994, contact_ids[2]),
        ("Devon's Leap-Day Birthday", "birthday", "Devon Perera", "Brother", "2000-02-29", 2000, contact_ids[3]),
        ("Elena's Birthday", "birthday", "Elena Gomez", "Partner", "1997-09-15", 1997, contact_ids[4]),
        ("Parents' Wedding Anniversary", "wedding_anniversary", "Parents", "Parents", "2001-12-18", 2001, None),
        ("Relationship Anniversary", "relationship_anniversary", "Elena Gomez", "Partner", "2021-05-20", 2021, contact_ids[4]),
        ("Chronos Project Launch Milestone", "milestone", None, None, f"{soon.year}-{soon.month:02d}-{soon.day:02d}", 2025, None),
    ]
    for title, etype, pname, rel, edate, oyear, cid in special_specs:
        sid = new_id()
        db["special_events"].insert_one(
            {
                "_id": sid,
                "id": sid,
                "user_id": user.id,
                "contact_id": cid,
                "title": title,
                "event_type": etype,
                "person_name": pname,
                "relationship": rel,
                "event_date": edate,
                "original_year": oyear,
                "recurrence_rule": "yearly",
                "reminder_days": [30, 14, 7, 3, 1, 0],
                "leap_day_policy": "feb28",
                "notes": "Fictional seed special date",
                "notification_enabled": True,
                "created_at": now,
                "updated_at": now,
            }
        )

    # 5 Goals (fictional)
    goals_data = [
        ("Complete AI Engineering Capstone", "Deliver production LangGraph assistant", 75, "active"),
        ("Run 100 km This Quarter", "Consistent 3x/week cardio habit", 60, "active"),
        ("Read 12 Technical Books", "1 book per month target", 83, "active"),
        ("Build Emergency Savings Reserve", "6 months living expenses", 50, "active"),
        ("Master Distributed Systems Patterns", "Finish DDIA + lab exercises", 40, "active"),
    ]
    for title, desc, prog, st in goals_data:
        gid = new_id()
        db["goals"].insert_one(
            {
                "_id": gid,
                "id": gid,
                "user_id": user.id,
                "title": title,
                "description": desc,
                "target_date": (today + timedelta(days=60)).isoformat(),
                "progress": prog,
                "status": st,
                "created_at": now,
                "updated_at": now,
            }
        )

    nid = new_id()
    db["notifications"].insert_one(
        {
            "_id": nid,
            "id": nid,
            "user_id": user.id,
            "title": "Welcome to Chronos AI (MongoDB Atlas)",
            "message": "Your fictional sample schedule, tasks, and special dates are stored in MongoDB.",
            "notification_type": "system",
            "priority": "normal",
            "is_read": False,
            "created_at": now,
        }
    )

    mid = new_id()
    db["user_memories"].insert_one(
        {
            "_id": mid,
            "id": mid,
            "user_id": user.id,
            "memory_type": "preference",
            "memory_key": "preferred_study_window",
            "memory_value": "Prefers deep computer vision study blocks between 8:00 PM and 10:30 PM",
            "source": "seed",
            "confidence": 1.0,
            "created_at": now,
            "updated_at": now,
        }
    )

    eid = new_id()
    db["email_logs"].insert_one(
        {
            "_id": eid,
            "id": eid,
            "user_id": user.id,
            "recipient": user.email,
            "subject": f"Your Daily Briefing — {today.strftime('%A, %b %d')} | Chronos AI",
            "email_type": "daily_briefing",
            "delivery_status": "mock_sent",
            "idempotency_key": f"seed-briefing-{today.isoformat()}",
            "provider_message_id": "mock-seed-001",
            "error_message": None,
            "html_body": "<p>Fictional sample daily briefing record (no email sent).</p>",
            "sent_at": now,
            "created_at": now,
        }
    )

    generate_daily_plan(db, user.id, user.timezone, today)
    print(f"Seeded fictional Chronos AI sample dataset into MongoDB ({db.name}) successfully.")


if __name__ == "__main__":
    seed_sample_data()
