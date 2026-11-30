

from app.aws.mock_provider import MockAWSProvider
from app.aws.provider import AWSProvider
from app.models.resources import DiscoveryResult, AWSResources


def discover_aws_resources(
    provider: AWSProvider | None = None
) -> DiscoveryResult:
    """Discover resources through the selected provider."""

    if provider is None:
        provider = MockAWSProvider()

    account = provider.get_account()
    ec2 = provider.get_ec2_instances()
    ebs = provider.get_ebs_volumes()
    ecs = provider.get_ecs_services()

    return DiscoveryResult(
        account=account,
        summary={
            "ec2_instances": len(ec2),
            "ebs_volumes": len(ebs),
            "ecs_services": len(ecs),
        },
        resources=AWSResources(
            ec2=ec2,
            ebs=ebs,
            ecs=ecs,
        ),
    )

