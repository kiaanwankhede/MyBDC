"""The two clients: one knows the workspace, the other one talks to SAP Business Data Cloud."""
import json

from ._calls import call

RECIPIENT = "sap-business-data-cloud"  # every SAP Databricks workspace has this recipient


class DatabricksClient:
    """Takes what the SDK needs from the notebook: the address of the workspace and the recipient that stands for SAP Business Data Cloud."""

    def __init__(self, dbutils, recipient_name=None):
        if not hasattr(dbutils, "secrets") or not hasattr(dbutils, "notebook"):
            raise ValueError("DatabricksClient needs the object dbutils of a Databricks notebook.")
        if recipient_name is not None and not isinstance(recipient_name, str):
            raise ValueError("The name of the recipient has to be a text.")
        self.dbutils = dbutils
        self.recipient_name = (recipient_name or RECIPIENT).strip()


class BdcConnectClient:
    """Describes and publishes shares. One client makes one request."""

    def __init__(self, databricks_client):
        if not isinstance(databricks_client, DatabricksClient):
            raise ValueError("BdcConnectClient needs a DatabricksClient.")
        self.databricks_client = databricks_client
        self._used = False

    def __enter__(self):
        return self

    def __exit__(self, *_):
        return None

    def _send(self, do, share_name, **args):
        if self._used:
            raise ValueError("This BdcConnectClient was used already. Create a new one for each request.")
        self._used = True
        return call(do, self.databricks_client.recipient_name, share_name, **args)

    def create_or_update_share(self, share_name, body, alias=None):
        """Title and descriptions of the share, in the form of Open Resource Discovery."""
        return self._send("share", share_name, body=_text(body), alias=alias)

    def create_or_update_share_csn(self, share_name, csn):
        """The columns of the shared tables, as Core Schema Notation."""
        return self._send("csn", share_name, body=_text(csn))

    def publish_data_product(self, share_name):
        """Makes the share a data product in the catalog of SAP Business Data Cloud."""
        return self._send("pub", share_name)

    def delete_share(self, share_name):
        """Takes the data product back. The share in Unity Catalog stays."""
        return self._send("del", share_name)


def _text(body):
    return body if isinstance(body, str) else json.dumps(body)
