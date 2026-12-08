"""Finding record shared by validators and checks."""
from dataclasses import asdict, dataclass


@dataclass(frozen=True)
class Finding:
    level: str  # ERROR | WARN
    check: str
    id: str
    msg: str

    def line(self) -> str:
        return f"{self.level} {self.check} {self.id}: {self.msg}"

    def to_dict(self) -> dict:
        return asdict(self)
