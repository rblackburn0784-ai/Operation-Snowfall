"""Bound small JSON/form API bodies without trusting client length headers."""
from starlette.responses import JSONResponse


MAX_API_BODY = 64 * 1024


class BoundedAPIRequest:
    def __init__(self, app, limit=MAX_API_BODY):
        self.app = app
        self.limit = limit

    async def __call__(self, scope, receive, send):
        if (scope["type"] != "http" or not scope.get("path", "").startswith("/v1/")
                or scope.get("method") not in ("POST", "PUT", "PATCH")):
            await self.app(scope, receive, send)
            return

        async def reject(status, detail):
            response = JSONResponse({"detail": detail}, status_code=status,
                                    headers={"Cache-Control": "no-store"})
            await response(scope, receive, send)

        lengths = [value for name, value in scope.get("headers", ())
                   if name.lower() == b"content-length"]
        if lengths:
            raw = lengths[0]
            if len(lengths) != 1 or not raw.isdigit() or len(raw) > 20:
                await reject(400, "Invalid content length")
                return
            if int(raw) > self.limit:
                await reject(413, "Request body too large")
                return
        body = bytearray()
        while True:
            message = await receive()
            if message["type"] == "http.disconnect":
                return
            chunk = message.get("body", b"")
            if len(body) + len(chunk) > self.limit:
                await reject(413, "Request body too large")
                return
            body.extend(chunk)
            if not message.get("more_body", False):
                break
        if lengths and int(lengths[0]) != len(body):
            await reject(400, "Invalid content length")
            return
        sent = False

        async def replay():
            nonlocal sent
            if not sent:
                sent = True
                return {"type": "http.request", "body": bytes(body), "more_body": False}
            return await receive()

        await self.app(scope, replay, send)
