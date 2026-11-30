
# CloudPilot - Mock AWS Provider

from app.aws.provider import AWSProvider

from app.aws.mock_data import (
    MOCK_AWS_ACCOUNT,
    MOCK_EC2_INSTANCES,
    MOCK_EBS_VOLUMES,
    MOCK_ECS_SERVICES,
)

from app.models.resources import (
    AWSAccount,
    EC2Instance,
    EBSVolume,
    ECSService,
)


class MockAWSProvider(AWSProvider):
    """
    Provides fictional AWS inventory.
    Used for local development and testing.
    """

    def get_account(self) -> AWSAccount:
        return AWSAccount(**MOCK_AWS_ACCOUNT)

    def get_ec2_instances(self) -> list[EC2Instance]:
        return [
            EC2Instance(**instance)
            for instance in MOCK_EC2_INSTANCES
        ]

    def get_ebs_volumes(self) -> list[EBSVolume]:
        return [
            EBSVolume(**volume)
            for volume in MOCK_EBS_VOLUMES
        ]

    def get_ecs_services(self) -> list[ECSService]:
        return [
            ECSService(**service)
            for service in MOCK_ECS_SERVICES
        ]
