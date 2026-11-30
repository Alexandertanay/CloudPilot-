
"""
CloudPilot - Evidence-Based Recommendation Engine

Analyzes discovered AWS resources and generates explainable
optimization recommendations.

IMPORTANT:
- Uses mock pricing assumptions, not live AWS prices.
- Does not execute infrastructure changes.
- All recommendations require customer approval.
"""

from typing import Any

from app.models.resources import AWSResources


# ---------------------------------------------------------
# CONFIGURABLE MOCK PRICING
# ---------------------------------------------------------

PRICING = {
    # Illustrative gp3 storage price in USD per GB per month.
    "ebs_gp3_per_gb_month": 0.08,
}

CURRENCY = "USD"


# ---------------------------------------------------------
# HELPER FUNCTIONS
# ---------------------------------------------------------

def get_value(obj: Any, *names: str, default=None):
    """Safely retrieve a value from a Pydantic model or dictionary."""

    for name in names:
        if isinstance(obj, dict):
            value = obj.get(name)
        else:
            value = getattr(obj, name, None)

        if value is not None:
            return value

    return default


def create_recommendation(
    recommendation_id: str,
    resource_id: str,
    resource_type: str,
    title: str,
    description: str,
    risk: str,
    risk_score: int,
    confidence_score: int,
    evidence: list,
    recommended_action: str,
    verification_checklist: list,
    savings=None,
    savings_status: str = "not_estimated",
):
    """Create a consistent recommendation response."""

    return {
        "id": recommendation_id,
        "recommendation_id": recommendation_id,
        "resource_id": resource_id,
        "resource_type": resource_type,
        "title": title,
        "recommendation_title": title,
        "description": description,
        "risk": risk,
        "risk_score": risk_score,
        "confidence_score": confidence_score,
        "evidence": evidence,
        "recommended_action": recommended_action,
        "verification_checklist": verification_checklist,
        "savings": savings,
        "estimated_monthly_savings": savings,
        "currency": CURRENCY,
        "savings_status": savings_status,
        "pricing_source": "CloudPilot illustrative mock pricing",
        "requires_approval": True,
        "approval_required": True,
        "status": "pending",
    }


# ---------------------------------------------------------
# EC2 ANALYSIS
# ---------------------------------------------------------

def analyze_ec2_instances(instances: list) -> list:
    recommendations = []

    for instance in instances:
        state = str(
            get_value(instance, "state", "status", default="")
        ).lower()

        instance_id = get_value(instance, "instance_id", "id")
        instance_name = get_value(instance, "name", default=instance_id)
        instance_type = get_value(instance, "instance_type", default="Unknown")

        if not instance_id:
            continue

        # A stopped instance does not incur normal EC2 compute
        # charges. Its attached EBS storage may still cost money.
        if state == "stopped":
            recommendations.append(
                create_recommendation(
                    recommendation_id=f"ec2-stopped-{instance_id}",
                    resource_id=instance_id,
                    resource_type="EC2",
                    title=f"Review stopped EC2 instance: {instance_name}",
                    description=(
                        "This EC2 instance is currently stopped. "
                        "Review whether it is still needed and check "
                        "its associated storage and other resources."
                    ),
                    risk="medium",
                    risk_score=45,
                    confidence_score=95,
                    evidence=[
                        f"Instance ID: {instance_id}",
                        f"Instance name: {instance_name}",
                        f"Instance type: {instance_type}",
                        f"Current state: {state}",
                    ],
                    recommended_action=(
                        "Verify ownership and business requirements. "
                        "If the instance is permanently unused, review "
                        "its attached volumes, backups and dependencies "
                        "before considering termination."
                    ),
                    verification_checklist=[
                        "Confirm the instance is not required by an application.",
                        "Check with the resource owner.",
                        "Review attached EBS volumes and snapshots.",
                        "Check whether backups or recovery dependencies exist.",
                        "Obtain approval before any termination.",
                    ],
                    savings=None,
                    savings_status="not_estimated",
                )
            )

    return recommendations


# ---------------------------------------------------------
# EBS ANALYSIS
# ---------------------------------------------------------

def analyze_ebs_volumes(volumes: list) -> list:
    recommendations = []

    for volume in volumes:
        state = str(
            get_value(volume, "state", "status", default="")
        ).lower()

        volume_id = get_value(volume, "volume_id", "id")
        volume_size = get_value(
            volume, "size_gb", "size", "volume_size", default=0
        )
        volume_type = str(
            get_value(volume, "volume_type", "type", default="gp3")
        ).lower()

        if not volume_id:
            continue

        # An available volume is unattached, but it may still
        # contain important data. Never assume it is safe to delete.
        if state == "available":

            savings = None
            savings_status = "not_estimated"

            # Estimate only for the configured gp3 mock price.
            # This is a potential storage-cost estimate, not
            # confirmed realizable savings.
            if volume_type == "gp3" and volume_size:
                savings = round(
                    float(volume_size)
                    * PRICING["ebs_gp3_per_gb_month"],
                    2,
                )
                savings_status = "illustrative_estimate"

            recommendations.append(
                create_recommendation(
                    recommendation_id=f"ebs-unattached-{volume_id}",
                    resource_id=volume_id,
                    resource_type="EBS",
                    title=f"Review unattached EBS volume: {volume_id}",
                    description=(
                        "This EBS volume is currently in the available "
                        "state and is not attached to an EC2 instance. "
                        "It may represent an avoidable storage cost."
                    ),
                    risk="medium",
                    risk_score=55,
                    confidence_score=90,
                    evidence=[
                        f"Volume ID: {volume_id}",
                        f"Volume state: {state}",
                        f"Volume size: {volume_size} GB",
                        f"Volume type: {volume_type}",
                    ],
                    recommended_action=(
                        "Identify the volume owner and inspect its data "
                        "and snapshot history. If confirmed unnecessary, "
                        "consider deleting it after approval."
                    ),
                    verification_checklist=[
                        "Identify the volume owner.",
                        "Check whether the volume contains important data.",
                        "Check application and recovery dependencies.",
                        "Verify whether a recent backup or snapshot exists.",
                        "Obtain approval before deletion.",
                    ],
                    savings=savings,
                    savings_status=savings_status,
                )
            )

    return recommendations


# ---------------------------------------------------------
# ECS ANALYSIS
# ---------------------------------------------------------

def analyze_ecs_services(services: list) -> list:
    recommendations = []

    for service in services:
        service_name = get_value(
            service, "service_name", "name", default="Unknown"
        )
        cluster_name = get_value(
            service, "cluster_name", "cluster", default="Unknown"
        )
        desired_count = get_value(
            service, "desired_count", default=None
        )
        running_count = get_value(
            service, "running_count", default=None
        )

        # A difference between desired and running tasks can indicate
        # a service health issue, not necessarily a cost opportunity.
        if (
            desired_count is not None
            and running_count is not None
            and int(running_count) < int(desired_count)
        ):
            service_id = f"{cluster_name}/{service_name}"

            recommendations.append(
                create_recommendation(
                    recommendation_id=f"ecs-task-mismatch-{service_name}",
                    resource_id=service_id,
                    resource_type="ECS",
                    title=f"Investigate ECS task mismatch: {service_name}",
                    description=(
                        "The number of running ECS tasks is below "
                        "the desired task count. Investigate service "
                        "health before making capacity changes."
                    ),
                    risk="high",
                    risk_score=80,
                    confidence_score=95,
                    evidence=[
                        f"Cluster: {cluster_name}",
                        f"Service: {service_name}",
                        f"Desired tasks: {desired_count}",
                        f"Running tasks: {running_count}",
                    ],
                    recommended_action=(
                        "Inspect ECS service events, task failures, "
                        "deployment status and resource constraints."
                    ),
                    verification_checklist=[
                        "Inspect ECS service events.",
                        "Check stopped task reasons.",
                        "Review application health and deployment status.",
                        "Check CPU and memory constraints.",
                        "Do not reduce desired capacity without investigation.",
                    ],
                    savings=None,
                    savings_status="not_estimated",
                )
            )

    return recommendations


# ---------------------------------------------------------
# MAIN RECOMMENDATION ENGINE
# ---------------------------------------------------------

def generate_recommendations(
    resources: AWSResources,
) -> list[dict]:
    """
    Analyze AWS resources and generate evidence-based recommendations.

    Returns a list of recommendations compatible with the existing
    CloudPilot approval workflow.
    """

    recommendations = []

    recommendations.extend(
        analyze_ec2_instances(resources.ec2)
    )

    recommendations.extend(
        analyze_ebs_volumes(resources.ebs)
    )

    recommendations.extend(
        analyze_ecs_services(resources.ecs)
    )

    return recommendations

