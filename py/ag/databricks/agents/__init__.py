"""Deploys agents that were logged with MLflow on Model Serving, and finds them again.

A stand-in of MyBDC for the package databricks-agents: the same names, written for this practice copy.
"""
from databricks.agents.deployments import Deployment, PermissionLevel, delete_deployment, deploy, get_deployments, get_permissions, list_deployments, set_permissions

__version__ = "1.9.1"
__all__ = ["Deployment", "PermissionLevel", "delete_deployment", "deploy", "get_deployments", "get_permissions", "list_deployments", "set_permissions"]
