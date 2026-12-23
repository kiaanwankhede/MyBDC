"""Feature Engineering in Unity Catalog: feature tables, training sets, models that know their features, and online stores.

This is a stand-in with its own code. The names and arguments are those of the package databricks-feature-engineering. The tables are those of the page,
so everything here ends in DataFrames and SQL statements, and the online stores are requests to the workspace (js/dbx-feat.js).
"""
from ._client import FeatureEngineeringClient
from ._entities import Feature, FeatureFunction, FeatureLookup, FeatureTable, PublishedTable, TrainingSet

__version__ = "0.13.0.1"
__all__ = ["FeatureEngineeringClient", "FeatureFunction", "FeatureLookup"]
