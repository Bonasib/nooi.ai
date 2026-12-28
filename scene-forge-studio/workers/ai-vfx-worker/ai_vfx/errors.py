class WorkerError(Exception):
    """A failure whose words may be shown. `status` is the HTTP answer, `exit` the CLI's."""

    def __init__(self, code: str, message: str, status: int = 422, exit: int = 2):
        super().__init__(message)
        self.code, self.message, self.status, self.exit = code, message, status, exit
