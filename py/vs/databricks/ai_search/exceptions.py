class AISearchException(Exception):
    """An answer of the workspace that is not a success."""

    def __init__(self, status_code, error_code, message):
        super().__init__(f"{error_code}: {message}" if error_code else message)
        self.status_code, self.error_code, self.message = status_code, error_code, message
