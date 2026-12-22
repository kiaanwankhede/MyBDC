"""display() and the classes for HTML, pictures, Markdown and more."""
import base64
import json
import os


def display(*objs, include=None, exclude=None, metadata=None, transient=None, display_id=None, raw=False, clear=False, **kwargs):
    from dbruntime.display import display as show
    if raw:
        import _mybdc
        for o in objs:
            _mybdc.mime(o)
        return None
    show(*objs)
    return DisplayHandle(display_id) if display_id else None


def publish_display_data(data, metadata=None, *, transient=None, **kwargs):
    import _mybdc
    if not _mybdc.mime(data) and "text/plain" in data:
        print(data["text/plain"])


def clear_output(wait=False):
    """Takes away what the cell has shown so far."""
    import _mybdc
    _mybdc.show(k="clear", wait=bool(wait))


class DisplayHandle:
    def __init__(self, display_id=None):
        self.display_id = display_id

    def display(self, obj, **kwargs):
        display(obj, **kwargs)

    def update(self, obj, **kwargs):
        clear_output(wait=True)
        display(obj, **kwargs)


class DisplayObject:
    """A value with its own way to be shown. data can be a text, bytes, an address or a file name."""
    _bytes = False

    def __init__(self, data=None, url=None, filename=None, metadata=None):
        if isinstance(data, str) and url is None and data.startswith(("http://", "https://")) and self._bytes:
            url, data = data, None
        elif isinstance(data, str) and self._bytes and filename is None and os.path.exists(data):
            filename, data = data, None
        self.url, self.filename = url, filename
        if filename is not None:
            with open(filename, "rb" if self._bytes else "r") as f:
                data = f.read()
        self.data = data
        self.metadata = metadata or {}


class HTML(DisplayObject):
    def _repr_html_(self):
        return self.data

    __html__ = _repr_html_


class Markdown(DisplayObject):
    def _repr_markdown_(self):
        return self.data


class Math(DisplayObject):
    def _repr_latex_(self):
        return f"$\\displaystyle {self.data.strip('$')}$"


class Latex(DisplayObject):
    def _repr_latex_(self):
        return self.data


class SVG(DisplayObject):
    def _repr_svg_(self):
        return self.data


class Javascript(DisplayObject):
    def _repr_html_(self):
        return f"<script>{self.data}</script>"


class JSON(DisplayObject):
    def _repr_html_(self):
        import html
        return f"<pre>{html.escape(json.dumps(self.data, indent=2, default=str))}</pre>"


class Pretty(DisplayObject):
    def __repr__(self):
        return self.data


class Image(DisplayObject):
    _bytes = True

    def __init__(self, data=None, url=None, filename=None, format=None, embed=None, width=None, height=None, retina=False, unconfined=False, metadata=None, alt=None):
        super().__init__(data, url, filename, metadata)
        self.width, self.height, self.alt = width, height, alt
        d = self.data or b""
        self.format = (format or ("jpeg" if d[:2] == b"\xff\xd8" else "gif" if d[:3] == b"GIF" else "png")).lower().replace("jpg", "jpeg")

    def _repr_html_(self):
        size = "".join(f' {k}="{v}"' for k, v in (("width", self.width), ("height", self.height), ("alt", self.alt)) if v)
        src = self.url if self.data is None else f"data:image/{self.format};base64,{base64.b64encode(self.data).decode()}"
        return f'<img src="{src}"{size}>'


class IFrame:
    def __init__(self, src, width, height, extras=None, **kwargs):
        self.src, self.width, self.height = src, width, height

    def _repr_html_(self):
        return f'<iframe width="{self.width}" height="{self.height}" src="{self.src}" frameborder="0" allowfullscreen></iframe>'


class Audio(DisplayObject):
    _bytes = True

    def _repr_html_(self):
        return f'<audio controls src="data:audio/wav;base64,{base64.b64encode(self.data).decode()}"></audio>'


class Code(DisplayObject):
    def _repr_html_(self):
        import html
        return f"<pre><code>{html.escape(self.data)}</code></pre>"


def set_matplotlib_formats(*formats, **kwargs):
    pass
