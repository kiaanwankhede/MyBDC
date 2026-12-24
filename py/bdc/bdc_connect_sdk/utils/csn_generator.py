"""Makes a first CSN document from the tables of a share."""
from .._calls import call
from ..auth import RECIPIENT


def generate_csn_template(share_name):
    return call("tpl", RECIPIENT, share_name)
