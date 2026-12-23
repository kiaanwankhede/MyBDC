"""MLflow tells the workspace here how often a judge ran. In MyBDC nothing is counted and nothing is sent."""


def record_judge_model_usage_success(**kwargs):
    return None


def record_judge_model_usage_failure(**kwargs):
    return None
