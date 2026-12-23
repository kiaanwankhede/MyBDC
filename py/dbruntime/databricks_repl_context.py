"""Where the code runs, in one object: some libraries read it from here."""
from pyspark._rt import ask


class ReplContext:
    def __init__(self, d):
        t = d["tags"]
        self.isInNotebook, self.isInCluster, self.isInJob = True, False, d["jobId"] is not None
        self.notebookId, self.notebookPath, self.user = d["notebookId"], d["notebookPath"], d["userName"]
        self.apiUrl, self.apiToken, self.sslTrustAll = d["apiUrl"], d["apiToken"], False
        self.workspaceId, self.workspaceUrl, self.browserHostName = d["workspaceId"], d["browserHostName"], d["browserHostName"]
        self.clusterId, self.jobId, self.currentRunId, self.idInJob, self.jobTaskType = None, d["jobId"], d["currentRunId"], d["currentRunId"], None
        self.jobGroupId = self.commandRunId = self.replId = None
        self.tags = t

    def __repr__(self):
        return f"ReplContext(notebookId={self.notebookId}, notebookPath={self.notebookPath}, user={self.user}, workspaceId={self.workspaceId}, workspaceUrl={self.workspaceUrl})"


def get_context():
    return ReplContext(ask("info", k="context")["v"])
