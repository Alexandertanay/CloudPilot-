
from app.core.config import settings
from app.aws.provider import AWSProvider
from app.aws.mock_provider import MockAWSProvider
from app.aws.aws_provider import Boto3AWSProvider


def get_aws_provider() -> AWSProvider:
    provider = settings.AWS_PROVIDER.lower()

    if provider == "mock":
        return MockAWSProvider()

    if provider == "aws":
        return Boto3AWSProvider()

    raise ValueError(
        f"Unsupported AWS provider: {provider}. "
        "Choose 'mock' or 'aws'."
    )
