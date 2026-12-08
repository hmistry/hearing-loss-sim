"""Check registry: name -> function(Project) -> list[Finding]."""
from collections.abc import Callable

REGISTRY: dict[str, Callable] = {}


def register(name: str):
    def deco(fn):
        REGISTRY[name] = fn
        return fn
    return deco
