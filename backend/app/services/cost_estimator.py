
from app.models.resources import AWSResources

from app.services.pricing import (
    HOURS_PER_MONTH,
    EC2_HOURLY_RATES_USD,
    EBS_MONTHLY_RATES_USD,
    FARGATE_VCPU_HOURLY_USD,
    FARGATE_MEMORY_GB_HOURLY_USD,
    DEFAULT_FARGATE_VCPU_PER_TASK,
    DEFAULT_FARGATE_MEMORY_GB_PER_TASK,
)


def estimate_monthly_costs(resources: AWSResources) -> dict:
    """
    Estimate monthly EC2, EBS and ECS Fargate costs.

    Uses illustrative mock pricing, not actual AWS billing data.
    """

    ec2_cost = 0.0
    ebs_cost = 0.0
    ecs_cost = 0.0

    resource_estimates = []
    unsupported_resources = []

    # -------------------------------------------------
    # 1. EC2 COST ESTIMATION
    # -------------------------------------------------

    for instance in resources.ec2:

        instance_type = instance.instance_type.lower()
        state = instance.state.lower()

        hourly_rate = EC2_HOURLY_RATES_USD.get(instance_type)

        if hourly_rate is None:
            unsupported_resources.append({
                "resource_id": instance.instance_id,
                "resource_type": "EC2",
                "reason": f"No mock pricing configured for {instance_type}",
            })
            continue

        # Stopped EC2 instances do not incur instance
        # compute charges, although attached EBS storage
        # may still incur charges.
        monthly_cost = (
            hourly_rate * HOURS_PER_MONTH
            if state == "running"
            else 0.0
        )

        ec2_cost += monthly_cost

        resource_estimates.append({
            "resource_id": instance.instance_id,
            "resource_type": "EC2",
            "instance_type": instance_type,
            "state": state,
            "monthly_cost_usd": round(monthly_cost, 2),
            "pricing_status": "estimated",
        })

    # -------------------------------------------------
    # 2. EBS COST ESTIMATION
    # -------------------------------------------------

    for volume in resources.ebs:

        volume_type = volume.volume_type.lower()
        size_gb = volume.size_gb

        monthly_rate = EBS_MONTHLY_RATES_USD.get(volume_type)

        if monthly_rate is None:
            unsupported_resources.append({
                "resource_id": volume.volume_id,
                "resource_type": "EBS",
                "reason": f"No mock pricing configured for {volume_type}",
            })
            continue

        # EBS storage can incur charges whether attached
        # to an instance or unattached.
        monthly_cost = size_gb * monthly_rate

        ebs_cost += monthly_cost

        resource_estimates.append({
            "resource_id": volume.volume_id,
            "resource_type": "EBS",
            "volume_type": volume_type,
            "size_gb": size_gb,
            "state": volume.state,
            "monthly_cost_usd": round(monthly_cost, 2),
            "pricing_status": "estimated",
        })

    # -------------------------------------------------
    # 3. ECS FARGATE COST ESTIMATION
    # -------------------------------------------------

    for service in resources.ecs:

        launch_type = service.launch_type.upper()

        if launch_type != "FARGATE":
            # ECS on EC2 is not estimated separately here,
            # to avoid double-counting its underlying EC2 costs.
            continue

        running_tasks = service.running_count

        vcpu = DEFAULT_FARGATE_VCPU_PER_TASK
        memory_gb = DEFAULT_FARGATE_MEMORY_GB_PER_TASK

        hourly_cost_per_task = (
            vcpu * FARGATE_VCPU_HOURLY_USD
            + memory_gb * FARGATE_MEMORY_GB_HOURLY_USD
        )

        monthly_cost = (
            hourly_cost_per_task
            * HOURS_PER_MONTH
            * running_tasks
        )

        ecs_cost += monthly_cost

        service_name = getattr(
            service,
            "service_name",
            "ECS Fargate service"
        )

        resource_estimates.append({
            "resource_id": service_name,
            "resource_type": "ECS FARGATE",
            "running_tasks": running_tasks,
            "vcpu_per_task": vcpu,
            "memory_gb_per_task": memory_gb,
            "monthly_cost_usd": round(monthly_cost, 2),
            "pricing_status": "estimated",
        })

    # -------------------------------------------------
    # 4. TOTAL COST
    # -------------------------------------------------

    total_cost = ec2_cost + ebs_cost + ecs_cost

    estimate_status = (
        "partial" if unsupported_resources else "complete"
    )

    return {
        "currency": "USD",
        "period": "monthly",
        "pricing_mode": "mock_estimate",
        "estimate_status": estimate_status,
        "total_monthly_estimated_cost_usd": round(total_cost, 2),

        "breakdown": {
            "ec2_monthly_cost_usd": round(ec2_cost, 2),
            "ebs_monthly_cost_usd": round(ebs_cost, 2),
            "ecs_fargate_monthly_cost_usd": round(ecs_cost, 2),
        },

        "resource_count": len(resource_estimates),
        "resources": resource_estimates,
        "unsupported_resources": unsupported_resources,

        "assumptions": [
            "730 hours per month.",
            "Illustrative USD pricing, not live AWS prices.",
            "EC2 compute costs are estimated only for running instances.",
            "EBS storage costs apply to attached and unattached volumes.",
            "Fargate uses assumed 0.5 vCPU and 1 GB memory per task.",
            "ECS EC2 launch type is excluded to avoid double-counting.",
            "Taxes, discounts, data transfer and additional charges are excluded.",
        ],
    }
