
from pydantic import BaseModel
from typing import Optional


class AWSAccount(BaseModel):
    account_id: str
    region: str
    provider: str
    connection_mode: str


class EC2Instance(BaseModel):
    instance_id: str
    name: str
    instance_type: str
    state: str
    region: str
    tags: dict[str, str]


class EBSVolume(BaseModel):
    volume_id: str
    size_gb: int
    volume_type: str
    state: str
    attached_instance: Optional[str] = None


class ECSService(BaseModel):
    cluster_name: str
    service_name: str
    desired_count: int
    running_count: int
    launch_type: str


class AWSResources(BaseModel):
    ec2: list[EC2Instance]
    ebs: list[EBSVolume]
    ecs: list[ECSService]


class DiscoveryResult(BaseModel):
    account: AWSAccount
    summary: dict[str, int]
    resources: AWSResources
