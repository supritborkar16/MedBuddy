"""'Reviewed with my doctor': the user's own note on one finding. It never changes a rule or an outcome; it only
lets the app show a finding calmly while nothing relevant has changed since the review."""
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from . import schedule
from .models import InteractionReview, InteractionRule, Medication

REVIEW_VALID_FOR = timedelta(days=365)


def snapshot(*meds: Medication) -> dict:
    return {str(m.id): {"dose_text": m.dose_text, "times": sorted(m.times)} for m in meds}


def review_state(db: Session, rv: InteractionReview, rule: InteractionRule, meds: list[Medication]) -> str | None:
    """None while the review still applies, else why the finding goes back to a normal warning."""
    if rule.severity != rv.rule_severity or rule.dataset_version.version != rv.rule_dataset_version:
        return "The interaction record has been updated since your review."
    if snapshot(*meds) != rv.medication_snapshot:
        return "A dose or time has changed since your review."
    if db.scalar(select(Medication.id).where(Medication.status == "active", Medication.created_at > rv.created_at,
                                             Medication.id.not_in([m.id for m in meds])).limit(1)):
        return "You have added a medicine since your review."
    if schedule.now().date() > rv.reviewed_on + REVIEW_VALID_FOR:
        return "More than 12 months have passed since your review."
    return None


def review_out(rv: InteractionReview, stale_reason: str | None) -> dict:
    return {"id": rv.id, "reviewer_name": rv.reviewer_name, "reviewer_role": rv.reviewer_role,
            "reviewed_on": rv.reviewed_on.isoformat(), "plan_text": rv.plan_text,
            "current": stale_reason is None, "stale_reason": stale_reason}


def attach_reviews(db: Session, result: dict, meds: list[Medication]) -> dict:
    """Add each side's medication_id and the latest matching review (or None) to every interaction finding."""
    by_product = {m.product_id: m for m in meds}
    for f in result["interactions"]:
        ma, mb = by_product.get(f["a"]["product_id"]), by_product.get(f["b"]["product_id"])
        f["a"]["medication_id"], f["b"]["medication_id"] = ma and ma.id, mb and mb.id
        f["review"] = None
        if not (ma and mb):
            continue
        rv = db.scalars(select(InteractionReview).where(
            InteractionReview.rule_id == f["rule_id"],
            InteractionReview.medication_a_id.in_([ma.id, mb.id]),
            InteractionReview.medication_b_id.in_([ma.id, mb.id]))
            .order_by(InteractionReview.created_at.desc(), InteractionReview.id.desc()).limit(1)).first()
        if rv:
            f["review"] = review_out(rv, review_state(db, rv, db.get(InteractionRule, rv.rule_id), [ma, mb]))
    return result
