#!/usr/bin/env python3
"""A LOCAL STAND-IN for a remote API, so the recipe runs offline. Not a real service.

    POST /v1/countries   {"codes": ["GB", "FR"]}
    200                  {"results": [{"code": "GB", "name": "United Kingdom", "currency": "GBP"}, ...]}

One result per code, in order; an unknown code gives {"code": ..., "name": null, "currency": null}.
At most 100 codes per request (HTTP 413 beyond that). Listens on 127.0.0.1:18089 only and appends
one line per request to api.log, so you can see how many requests a run made.
"""
import json
from http.server import BaseHTTPRequestHandler, HTTPServer

COUNTRIES = {
    "GB": ("United Kingdom", "GBP"), "FR": ("France", "EUR"), "DE": ("Germany", "EUR"),
    "JP": ("Japan", "JPY"), "BR": ("Brazil", "BRL"), "US": ("United States", "USD"),
}
MAX_CODES = 100


class Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))))
        codes = body.get("codes", [])
        status = 200 if self.path == "/v1/countries" and len(codes) <= MAX_CODES else (413 if len(codes) > MAX_CODES else 404)
        results = []
        for code in codes if status == 200 else []:
            name, currency = COUNTRIES.get(code, (None, None))
            results.append({"code": code, "name": name, "currency": currency})
        with open("api.log", "a", encoding="utf-8") as log:
            log.write(f"POST {self.path} {status} codes={len(codes)}\n")
        payload = json.dumps({"results": results}).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def log_message(self, *args):  # quiet: api.log is the only log
        pass


if __name__ == "__main__":
    HTTPServer(("127.0.0.1", 18089), Handler).serve_forever()
