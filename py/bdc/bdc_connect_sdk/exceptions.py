"""Errors of the SDK: one class for each kind of answer."""
import json


class ApiException(Exception):
    def __init__(self, status=None, reason=None, body=None):
        self.status, self.reason, self.body = status, reason, body
        super().__init__(f"({status})\nReason: {reason}\n" + (f"HTTP response body: {body}\n" if body else ""))


class BadRequestException(ApiException):
    pass


class ForbiddenException(ApiException):
    pass


class NotFoundException(ApiException):
    pass


class ConflictException(ApiException):
    pass


class ServiceException(ApiException):
    pass


_KINDS = {400: (BadRequestException, "Bad Request"), 403: (ForbiddenException, "Forbidden"), 404: (NotFoundException, "Not Found"), 409: (ConflictException, "Conflict")}


def error(status, message):
    kind, reason = _KINDS.get(status, (ServiceException, "Server Error"))
    return kind(status, reason, json.dumps({"errorCode": status, "message": message}, ensure_ascii=False))
