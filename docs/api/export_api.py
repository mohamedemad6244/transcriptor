"""Export the FastAPI OpenAPI schema and build a Postman v2.1 collection from it."""
import json
import sys
from pathlib import Path

out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)

from app.main import app  # noqa: E402

spec = app.openapi()
# The app reads the token from an "authorization" header parameter. Describe it as bearer auth instead,
# so Swagger shows an Authorize button and Postman inherits the collection token.
spec.setdefault("components", {}).setdefault("securitySchemes", {})["bearerAuth"] = {"type": "http", "scheme": "bearer", "bearerFormat": "JWT"}
spec["servers"] = [{"url": "http://localhost:8000", "description": "Local"}]
for _path, _p in spec["paths"].items():
    for _o in _p.values():
        if not isinstance(_o, dict):
            continue
        ps = _o.get("parameters", [])
        if any(x["in"] == "header" and x["name"] == "authorization" for x in ps):
            _o["security"] = [{"bearerAuth": []}]
            # Only the recording keeps ?token=: an audio or video player cannot send a header.
            keep_token = _path.endswith("/media")
            _o["parameters"] = [x for x in ps if not (x["in"] == "header" and x["name"] == "authorization")
                                and not (x["in"] == "query" and x["name"] == "token" and not keep_token)]
            for x in _o["parameters"]:
                if x["in"] == "query" and x["name"] == "token":
                    x["description"] = "The sign-in token, for players that cannot send the Authorization header."
            if not _o["parameters"]:
                del _o["parameters"]
(out / "openapi.json").write_text(json.dumps(spec, ensure_ascii=False, indent=2), encoding="utf-8")

schemas = spec.get("components", {}).get("schemas", {})


def resolve(s):
    while s and "$ref" in s:
        s = schemas[s["$ref"].split("/")[-1]]
    return s or {}


def sample(s, depth=0):
    s = resolve(s)
    if depth > 4:
        return None
    for k in ("example", "default"):
        if k in s and s[k] is not None:
            return s[k]
    if s.get("examples"):
        return s["examples"][0]
    for k in ("anyOf", "oneOf", "allOf"):
        if k in s:
            opts = [o for o in s[k] if resolve(o).get("type") != "null"]
            return sample(opts[0], depth) if opts else None
    if "enum" in s:
        return s["enum"][0]
    t = s.get("type")
    if t == "object" or "properties" in s:
        return {k: sample(v, depth + 1) for k, v in s.get("properties", {}).items()}
    if t == "array":
        return [sample(s.get("items", {}), depth + 1)]
    if t == "integer":
        return 0
    if t == "number":
        return 0
    if t == "boolean":
        return False
    if t == "string":
        return {"date-time": "2026-01-01T10:00:00Z", "date": "2026-01-01", "binary": ""}.get(s.get("format"), "")
    return None


folders = {}
count = 0
for path, ops in spec["paths"].items():
    for method, op in ops.items():
        if method not in ("get", "post", "put", "patch", "delete"):
            continue
        count += 1
        params = op.get("parameters", [])
        segs = [(":" + p[1:-1]) if p.startswith("{") else p for p in path.strip("/").split("/") if p]
        url = {
            "raw": "{{baseUrl}}/" + "/".join(segs),
            "host": ["{{baseUrl}}"],
            "path": segs,
        }
        q = [{"key": p["name"], "value": "" if sample(p.get("schema", {})) is None else str(sample(p.get("schema", {}))),
              "description": p.get("description", ""), "disabled": not p.get("required", False)}
             for p in params if p["in"] == "query"]
        if q:
            url["query"] = q
        v = [{"key": p["name"], "value": "", "description": p.get("description", "")} for p in params if p["in"] == "path"]
        if v:
            url["variable"] = v
        req = {"method": method.upper(), "header": [], "url": url, "description": op.get("description", "")}
        if not op.get("security"):
            req["auth"] = {"type": "noauth"}
        content = op.get("requestBody", {}).get("content", {})
        if "application/json" in content:
            req["header"].append({"key": "Content-Type", "value": "application/json"})
            body = sample(content["application/json"].get("schema", {}))
            req["body"] = {"mode": "raw", "raw": json.dumps(body, ensure_ascii=False, indent=2),
                           "options": {"raw": {"language": "json"}}}
        elif "multipart/form-data" in content:
            sch = resolve(content["multipart/form-data"].get("schema", {}))
            fd = []
            for k, p in sch.get("properties", {}).items():
                rp = resolve(p)
                is_file = rp.get("format") == "binary" or resolve(rp.get("items", {})).get("format") == "binary" \
                    or any(resolve(o).get("format") == "binary" for o in rp.get("anyOf", []))
                fd.append({"key": k, "type": "file", "src": []} if is_file
                          else {"key": k, "type": "text", "value": "" if sample(p) is None else str(sample(p))})
            req["body"] = {"mode": "formdata", "formdata": fd}
        elif "application/x-www-form-urlencoded" in content:
            sch = resolve(content["application/x-www-form-urlencoded"].get("schema", {}))
            req["body"] = {"mode": "urlencoded", "urlencoded": [
                {"key": k, "value": "" if sample(p) is None else str(sample(p))} for k, p in sch.get("properties", {}).items()]}
        item_extra = {}
        if path == "/auth/login":
            item_extra["event"] = [{"listen": "test", "script": {"type": "text/javascript", "exec": [
                "const t = pm.response.json().token;", "if (t) pm.collectionVariables.set('token', t);"]}}]
        tag = (op.get("tags") or ["other"])[0]
        folders.setdefault(tag, []).append({"name": op.get("summary") or f"{method.upper()} {path}", "request": req, "response": [], **item_extra})

collection = {
    "info": {"name": spec["info"]["title"], "description": f"Generated from the OpenAPI schema (version {spec['info'].get('version', '')}). "
             "Set baseUrl, then run Auth > login: it saves the token for every other request.",
             "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json"},
    "auth": {"type": "bearer", "bearer": [{"key": "token", "value": "{{token}}", "type": "string"}]},
    "variable": [{"key": "baseUrl", "value": "http://localhost:8000"}, {"key": "token", "value": ""}],
    "item": [{"name": t, "item": items} for t, items in folders.items()],
}
(out / "postman_collection.json").write_text(json.dumps(collection, ensure_ascii=False, indent=2), encoding="utf-8")
print(count, "endpoints;", {t: len(i) for t, i in folders.items()})
print("security schemes:", list(spec.get("components", {}).get("securitySchemes", {})))
print("unsecured:", sum(1 for p in spec["paths"].values() for m, o in p.items() if isinstance(o, dict) and not o.get("security")))
