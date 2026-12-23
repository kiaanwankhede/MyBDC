"""An online store: a small database with the newest values of features."""


class DatabricksOnlineStore:
    def __init__(self, name, capacity=None, read_replica_count=0, creation_timestamp=None, creator=None, state=None, usage_policy_id=None):
        self.name, self.capacity, self.read_replica_count = name, capacity, read_replica_count
        self.creation_timestamp, self.creator, self.state, self.usage_policy_id = creation_timestamp, creator, state, usage_policy_id

    def __repr__(self):
        return "DatabricksOnlineStore(" + ", ".join(f"{k}={v!r}" for k, v in vars(self).items() if v is not None) + ")"
