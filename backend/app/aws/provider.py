
from abc import ABC, abstractmethod

from app.models.resources import (
    AWSAccount,
    EC2Instance,
    EBSVolume,
    ECSService,
)


class AWSProvider(ABC):
    """Contract that every AWS inventory provider must follow."""

    @abstractmethod
    def get_account(self) -> AWSAccount:
        pass

    @abstractmethod
    def get_ec2_instances(self) -> list[EC2Instance]:
        pass

    @abstractmethod
    def get_ebs_volumes(self) -> list[EBSVolume]:
        pass

    @abstractmethod
    def get_ecs_services(self) -> list[ECSService]:
        pass
