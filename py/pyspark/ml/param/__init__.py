"""The names of parameters. MLflow asks for them when it logs a parameter."""


class Param:
    def __init__(self, parent, name, doc, typeConverter=None):
        self.parent = getattr(parent, "uid", parent)
        self.name = name
        self.doc = doc
        self.typeConverter = typeConverter

    def __str__(self):
        return f"{self.parent}__{self.name}"


class Params:
    pass
