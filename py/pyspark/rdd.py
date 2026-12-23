"""Serverless compute has no RDDs: df.rdd says so. The names are here for libraries that import them."""


class BoundedFloat(float):
    """A number with the borders between which it was estimated."""

    def __new__(cls, mean, confidence, low, high):
        x = float.__new__(cls, mean)
        x.confidence, x.low, x.high = confidence, low, high
        return x


class RDD:
    pass


class PipelinedRDD(RDD):
    pass
