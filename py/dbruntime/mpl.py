"""The Matplotlib backend of notebooks: plt.show() puts the pictures into the results of the cell."""
from matplotlib.backend_bases import _Backend
from matplotlib.backends.backend_agg import FigureCanvasAgg, FigureManagerBase

import _mybdc


@_Backend.export
class _Notebook(_Backend):
    FigureCanvas = FigureCanvasAgg
    FigureManager = FigureManagerBase

    @staticmethod
    def show(*args, **kwargs):
        _mybdc.figures()
