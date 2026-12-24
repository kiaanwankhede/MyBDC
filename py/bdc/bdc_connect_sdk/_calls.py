"""The way to the page, which plays the part of SAP Business Data Cloud."""
import _wks

from .exceptions import error


def call(do, recipient, share, **args):
    if not isinstance(share, str) or not share.strip():
        raise ValueError("The name of the share is missing.")
    answer = _wks.ask("bdc", do=do, rec=recipient, share=share.strip(), **args)
    if "bad" in answer:
        raise error(answer["bad"]["status"], answer["bad"]["msg"])
    return answer["v"]
