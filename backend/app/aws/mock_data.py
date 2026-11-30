
# CloudPilot - Mock AWS Inventory
# These are fictional AWS resources for local development.

MOCK_AWS_ACCOUNT = {
    "account_id": "123456789012",
    "region": "ap-south-1",
    "provider": "AWS",
    "connection_mode": "mock"
}


# Mock EC2 Instances
MOCK_EC2_INSTANCES = [
    {
        "instance_id": "i-0a123456789abcdef",
        "name": "cloudpilot-api-server",
        "instance_type": "t3.medium",
        "state": "running",
        "region": "ap-south-1",
        "tags": {
            "Environment": "development",
            "Project": "CloudPilot"
        }
    },
    {
        "instance_id": "i-0b123456789abcdef",
        "name": "cloudpilot-worker",
        "instance_type": "t3.large",
        "state": "stopped",
        "region": "ap-south-1",
        "tags": {
            "Environment": "testing",
            "Project": "CloudPilot"
        }
    }
]


# Mock EBS Volumes
MOCK_EBS_VOLUMES = [
    {
        "volume_id": "vol-0123456789abcdef0",
        "size_gb": 100,
        "volume_type": "gp3",
        "state": "in-use",
        "attached_instance": "i-0a123456789abcdef"
    },
    {
        "volume_id": "vol-0987654321abcdef0",
        "size_gb": 50,
        "volume_type": "gp3",
        "state": "available",
        "attached_instance": None
    }
]


# Mock ECS Services
MOCK_ECS_SERVICES = [
    {
        "cluster_name": "cloudpilot-production",
        "service_name": "api-service",
        "desired_count": 2,
        "running_count": 2,
        "launch_type": "FARGATE"
    }
]

