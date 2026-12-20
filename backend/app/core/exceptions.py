class DomainError(Exception):
    """Base de errores controlados del dominio (evita filtrar stack traces)."""

    status_code: int = 400

    def __init__(self, message: str) -> None:
        super().__init__(message)
        self.message = message


class UnauthorizedError(DomainError):
    status_code = 401


class ForbiddenActionError(DomainError):
    status_code = 403


class EntityNotFoundError(DomainError):
    status_code = 404


class BusinessRuleError(DomainError):
    status_code = 400


class ExportFormatError(DomainError):
    status_code = 400