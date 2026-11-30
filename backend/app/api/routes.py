
from typing import Literal
from app.services.cost_estimator import estimate_monthly_costs

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.database import save_decision, get_decision_history
from app.services.discovery import discover_aws_resources
from app.services.recommendations import generate_recommendations

router = APIRouter()


# Customer decision request
class DecisionRequest(BaseModel):
    decision: Literal["approved", "rejected"]
    reason: str | None = None


# ------------------------------------------
# AWS DISCOVERY
# ------------------------------------------

@router.get("/discovery")
def get_discovery():
    result = discover_aws_resources()

    return {
        "success": True,
        "message": "AWS discovery completed successfully",
        "data": result,
    }


# ------------------------------------------
# RECOMMENDATIONS
# ------------------------------------------

@router.get("/recommendations")
def get_recommendations():
    discovery_result = discover_aws_resources()

    recommendations = generate_recommendations(
        discovery_result.resources
    )

    # Get previously recorded customer decisions
    history = get_decision_history()

    # Latest decision for each recommendation
    latest_decisions = {}

    for record in history:
        recommendation_id = record["recommendation_id"]

        if recommendation_id not in latest_decisions:
            latest_decisions[recommendation_id] = record["decision"]

    # Update recommendation status
    for recommendation in recommendations:
        recommendation["status"] = latest_decisions.get(
            recommendation["id"],
            "pending"
        )

    pending_count = sum(
        1 for item in recommendations
        if item["status"] == "pending"
    )

    return {
        "success": True,
        "message": "Recommendations generated successfully",
        "summary": {
            "total_recommendations": len(recommendations),
            "pending": pending_count,
        },
        "data": recommendations,
    }


# ------------------------------------------
# APPROVE OR REJECT RECOMMENDATION
# ------------------------------------------

@router.post("/recommendations/{recommendation_id}/decision")
def submit_decision(
    recommendation_id: str,
    request: DecisionRequest,
):
    discovery_result = discover_aws_resources()

    recommendations = generate_recommendations(
        discovery_result.resources
    )

    # Confirm that this recommendation exists
    recommendation = next(
        (
            item for item in recommendations
            if item["id"] == recommendation_id
        ),
        None,
    )

    if recommendation is None:
        raise HTTPException(
            status_code=404,
            detail="Recommendation not found",
        )

    # Store customer decision in SQLite
    record_id = save_decision(
        recommendation_id=recommendation["id"],
        resource_id=recommendation["resource_id"],
        resource_type=recommendation["resource_type"],
        recommendation_title=recommendation["title"],
        decision=request.decision,
        reason=request.reason,
    )

    return {
        "success": True,
        "message": f"Recommendation {request.decision} successfully",
        "data": {
            "record_id": record_id,
            "recommendation_id": recommendation_id,
            "decision": request.decision,
            "reason": request.reason,
            "requires_approval": True,
        },
    }


# ------------------------------------------
# CHANGE HISTORY
# ------------------------------------------

@router.get("/history")
def get_history():
    history = get_decision_history()

    return {
        "success": True,
        "total_records": len(history),
        "data": history,
    }

@router.get("/costs")
def get_costs():
    discovery_result = discover_aws_resources()

    cost_data = estimate_monthly_costs(
        discovery_result.resources
    )

    return {
        "success": True,
        "message": "Cost estimation completed successfully",
        "data": cost_data
    }



