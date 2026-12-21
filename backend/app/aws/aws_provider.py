
import boto3

from app.aws.provider import AWSProvider
from app.core.config import settings

from app.models.resources import (
    AWSAccount,
    EC2Instance,
    EBSVolume,
    ECSService,
)


class Boto3AWSProvider(AWSProvider):
    """
    Read-only AWS inventory provider.

    Discovers EC2, EBS and ECS resources.
    Does not create, modify or delete AWS resources.
    """

    def __init__(self):
        self.region = settings.AWS_REGION

        self.ec2_client = boto3.client(
            "ec2",
            region_name=self.region,
        )

        self.ecs_client = boto3.client(
            "ecs",
            region_name=self.region,
        )

        self.sts_client = boto3.client(
            "sts",
            region_name=self.region,
        )

    def get_account(self) -> AWSAccount:
        identity = self.sts_client.get_caller_identity()

        return AWSAccount(
            account_id=identity["Account"],
            region=self.region,
            provider="AWS",
            connection_mode="real",
        )

    def get_ec2_instances(self) -> list[EC2Instance]:
        instances = []

        paginator = self.ec2_client.get_paginator(
            "describe_instances"
        )

        for page in paginator.paginate():
            for reservation in page.get("Reservations", []):
                for instance in reservation.get("Instances", []):

                    tags = {
                        tag["Key"]: tag["Value"]
                        for tag in instance.get("Tags", [])
                    }

                    instances.append(
                        EC2Instance(
                            instance_id=instance["InstanceId"],
                            name=tags.get("Name"),
                            instance_type=instance["InstanceType"],
                            state=instance["State"]["Name"],
                            region=self.region,
                            tags=tags,
                        )
                    )

        return instances

    def get_ebs_volumes(self) -> list[EBSVolume]:
        volumes = []

        paginator = self.ec2_client.get_paginator(
            "describe_volumes"
        )

        for page in paginator.paginate():
            for volume in page.get("Volumes", []):

                attachments = volume.get("Attachments", [])

                attached_instance = (
                    attachments[0]["InstanceId"]
                    if attachments
                    else None
                )

                volumes.append(
                    EBSVolume(
                        volume_id=volume["VolumeId"],
                        size_gb=volume["Size"],
                        volume_type=volume["VolumeType"],
                        state=volume["State"],
                        attached_instance=attached_instance,
                    )
                )

        return volumes

    def get_ecs_services(self) -> list[ECSService]:
        services = []

        cluster_paginator = self.ecs_client.get_paginator(
            "list_clusters"
        )

        for cluster_page in cluster_paginator.paginate():
            cluster_arns = cluster_page.get("clusterArns", [])

            if not cluster_arns:
                continue

            service_paginator = self.ecs_client.get_paginator(
                "list_services"
            )

            for service_page in service_paginator.paginate(
                cluster=cluster_arns
            ):
                service_arns = service_page.get("serviceArns", [])

                if not service_arns:
                    continue

                details = self.ecs_client.describe_services(
                    cluster=cluster_arns[0],
                    services=service_arns,
                )

                for service in details.get("services", []):
                    services.append(
                        ECSService(
                            cluster_name=service["clusterArn"].split("/")[-1],
                            service_name=service["serviceName"],
                            desired_count=service["desiredCount"],
                            running_count=service["runningCount"],
                            launch_type=service.get("launchType", "UNKNOWN"),
                        )
                    )

        return services
