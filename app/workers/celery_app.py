from celery import Celery
from app.core.config import settings

celery_app = Celery(
    "policy_auditor",
    broker=settings.CELERY_BROKER_URL,
    backend=settings.CELERY_RESULT_BACKEND,
    include=["app.workers.tasks"])

celery_app.conf.update(
    task_serializer="json", result_serializer="json",
    accept_content=["json"], task_track_started=True,
    task_acks_late=True, task_reject_on_worker_lost=True,
    worker_prefetch_multiplier=1, task_soft_time_limit=1800,
    task_time_limit=2100, result_expires=86400,
    task_default_queue="audit_queue",
    task_routes={
        "app.workers.tasks.run_audit_chord": {"queue": "audit_queue"},
        "app.workers.tasks.execute_audit_on_target": {"queue": "audit_queue"},
        "app.workers.tasks.finalize_audit_run": {"queue": "audit_queue"}},
    timezone="UTC", enable_utc=True)
