"""Shared argparse setup for tools/ CLIs."""
import argparse
from pathlib import Path


def _root(value: str) -> Path:
    path = Path(value)
    if not path.is_dir():
        raise argparse.ArgumentTypeError(f"{value}: not a directory")
    return path


def make_parser(prog: str, description: str) -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog=prog, description=description)
    p.add_argument("--root", type=_root, default=Path.cwd(),
                   help="project root (default: current directory)")
    return p
