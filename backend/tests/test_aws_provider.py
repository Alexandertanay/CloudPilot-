import pytest
from unittest.mock import patch
from botocore.exceptions import ClientError, NoCredentialsError

from app.aws.factory import get_aws_provider
from app.aws.mock_provider import MockAWSProvider
from app.aws.aws_provider import handle_aws_errors
from app.aws.exceptions import (
    AWSAuthenticationError,
    AWSPermissionError,
)
from app.services.discovery import discover_aws_resources


def test_mock_provider_returns_inventory():
    provider = MockAWSProvider()

    assert provider.get_account() is not None
    assert len(provider.get_ec2_instances()) > 0
    assert len(provider.get_ebs_volumes()) > 0
    assert len(provider.get_ecs_services()) > 0


def test_factory_selects_mock_provider():
    with patch("app.aws.factory.settings") as mock_settings:
        mock_settings.AWS_PROVIDER = "mock"

        provider = get_aws_provider()

    assert isinstance(provider, MockAWSProvider)


def test_discovery_returns_correct_resource_counts():
    result = discover_aws_resources(provider=MockAWSProvider())

    assert result.summary["ec2_instances"] == len(result.resources.ec2)
    assert result.summary["ebs_volumes"] == len(result.resources.ebs)
    assert result.summary["ecs_services"] == len(result.resources.ecs)


def test_missing_credentials_are_translated():
    @handle_aws_errors
    def failing_function():
        raise NoCredentialsError()

    with pytest.raises(AWSAuthenticationError):
        failing_function()


def test_permission_errors_are_translated():
    error = ClientError(
        {
            "Error": {
                "Code": "AccessDenied",
                "Message": "Access denied",
            }
        },
        "DescribeInstances",
    )

    @handle_aws_errors
    def failing_function():
        raise error

    with pytest.raises(AWSPermissionError):
        failing_function()