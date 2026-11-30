
"""
CloudPilot mock pricing configuration.

These are illustrative USD rates for local development.
They are NOT live AWS prices or regional billing quotes.
"""

HOURS_PER_MONTH = 730

# Illustrative EC2 Linux on-demand hourly rates
EC2_HOURLY_RATES_USD = {
    "t3.medium": 0.0416,
    "t3.large": 0.0832,
}

# Illustrative EBS monthly storage rates per GB
EBS_MONTHLY_RATES_USD = {
    "gp3": 0.08,
    "gp2": 0.10,
}

# Illustrative AWS Fargate Linux rates
FARGATE_VCPU_HOURLY_USD = 0.04048
FARGATE_MEMORY_GB_HOURLY_USD = 0.004445

# Assumed ECS Fargate task configuration
DEFAULT_FARGATE_VCPU_PER_TASK = 0.5
DEFAULT_FARGATE_MEMORY_GB_PER_TASK = 1.0
