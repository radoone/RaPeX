"""Refresh each deployed v2 function's own dependencies without application overlays.

prepare snapshots all regional functions (read-only); stage freezes dependency inputs;
validate installs each unique dependency tree once and builds every preserved source;
deploy --execute NAME... starts at most three updates, changing buildConfig.source only;
check verifies operations and complete configuration parity. No command runs on import.
Private snapshots may contain runtime secrets. Never print their contents.
"""
import argparse
import copy
import fcntl
import hashlib
import io
import json
import os
from pathlib import Path
import re
import shutil
import stat
import subprocess
import time
import urllib.parse
import urllib.request
import zipfile

REPO = Path(__file__).resolve().parents[3]
ROOT = REPO / "outputs/dependency-review-2026-11-20/functions-release"
VERSIONS = REPO / "outputs/dependency-review-2026-11-20/selected-versions.json"
NODE = Path("/Users/radoone/.nvm/versions/node/v22.23.4/bin/node")
NPM = Path("/Users/radoone/.npm/_npx/57098e76d8736150/node_modules/npm/bin/npm-cli.js")
BASE = "https://cloudfunctions.googleapis.com/v2/projects/rapex-99a2c/locations/europe-west1"
GROUPS = ("dependencies", "devDependencies", "optionalDependencies", "peerDependencies")


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def encoded(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":")).encode()


def private_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_suffix(path.suffix + ".tmp")
    temp.write_text(json.dumps(value, indent=2) + "\n")
    temp.chmod(0o600)
    temp.replace(path)


def read_json(path):
    return json.loads(path.read_text())


class Api:
    def __init__(self):
        self.credential = ""
        self.expires = 0

    def headers(self):
        if time.monotonic() >= self.expires:
            env = dict(os.environ, CLOUDSDK_PYTHON="/opt/homebrew/bin/python3.14")
            self.credential = subprocess.check_output(["gcloud", "auth", "print-access-token"], text=True, env=env).strip()
            self.expires = time.monotonic() + 2400
        return {"Authorization": "Bearer " + self.credential}

    def json(self, url, body=None, method=None):
        request = urllib.request.Request(url, data=None if body is None else encoded(body),
            headers={**self.headers(), "Content-Type": "application/json"}, method=method)
        with urllib.request.urlopen(request, timeout=180) as response:
            return json.load(response)

    def download(self, source):
        url = "https://storage.googleapis.com/storage/v1/b/" + urllib.parse.quote(source["bucket"], safe="")
        url += "/o/" + urllib.parse.quote(source["object"], safe="") + "?alt=media"
        if source.get("generation"):
            url += "&generation=" + str(source["generation"])
        with urllib.request.urlopen(urllib.request.Request(url, headers=self.headers()), timeout=180) as response:
            return response.read()


def list_functions(api):
    functions, page = [], ""
    while True:
        query = {"pageSize": 1000}
        if page:
            query["pageToken"] = page
        result = api.json(BASE + "/functions?" + urllib.parse.urlencode(query))
        if result.get("unreachable"):
            raise RuntimeError("Function inventory contains unreachable locations")
        functions.extend(result.get("functions", []))
        page = result.get("nextPageToken", "")
        if not page:
            return functions


def archive_files(raw):
    files = {}
    with zipfile.ZipFile(io.BytesIO(raw)) as archive:
        for entry in archive.infolist():
            name = entry.filename
            if entry.is_dir():
                continue
            if name in files or Path(name).is_absolute() or ".." in Path(name).parts or "\\" in name:
                raise ValueError("Unsafe or duplicate source archive path")
            if stat.S_ISLNK(entry.external_attr >> 16):
                raise ValueError("Source archive symlinks are not supported")
            files[name] = archive.read(entry)
    if "package.json" not in files or "package-lock.json" not in files:
        raise ValueError("Deployed bundle has no manifest/lock")
    return files


def application_hashes(files):
    # Include prompts, compiled lib, scripts and hidden files, not just src/*.ts.
    return {name: digest(raw) for name, raw in files.items() if name not in ("package.json", "package-lock.json")}


def refreshed_manifest(before, selected):
    after = copy.deepcopy(before)
    changes = {}
    for group in GROUPS:
        for name, version in before.get(group, {}).items():
            # Peer ranges are compatibility contracts, not packages we install.
            if group == "peerDependencies":
                continue
            if name not in selected:
                raise ValueError("No selected version for existing dependency: " + name)
            chosen = selected[name]
            if not re.fullmatch(r"\d+\.\d+\.\d+", chosen):
                raise ValueError("Expected an exact stable version: " + name)
            after[group][name] = chosen
            if chosen != version:
                changes[group + ":" + name] = {"before": version, "after": chosen}
    # Refresh only override selectors already present in this function.
    def overrides(values):
        result = {}
        for selector, value in values.items():
            if isinstance(value, dict):
                result[selector] = overrides(value)
                continue
            name = selector if selector.startswith("@") and selector.count("@") == 1 else selector.rsplit("@", 1)[0] if "@" in selector else selector
            result[selector] = selected.get(name, value)
        return result
    if "overrides" in before:
        after["overrides"] = overrides(before["overrides"])
        if after["overrides"] != before["overrides"]:
            changes["overrides"] = {"before": before["overrides"], "after": after["overrides"]}
    for group in GROUPS:
        assert set(after.get(group, {})) == set(before.get(group, {})), "Dependency spread"
    for key in set(before) | set(after):
        if key not in (*GROUPS, "overrides"):
            assert before.get(key) == after.get(key), "Nondependency manifest change: " + key
    return after, changes


def normalized(value):
    if isinstance(value, list):
        return sorted((normalized(item) for item in value), key=lambda item: json.dumps(item, sort_keys=True))
    if isinstance(value, dict):
        return {key: normalized(item) for key, item in value.items()}
    return value


def preserved_config(function):
    result = copy.deepcopy(function)
    for key in ("state", "stateMessages", "updateTime", "createTime"):
        result.pop(key, None)
    build = result.get("buildConfig", {})
    for key in ("source", "sourceProvenance", "build"):
        build.pop(key, None)
    # These are generated output identifiers; all service configuration remains.
    result.get("serviceConfig", {}).pop("revision", None)
    return normalized(result)


def prepare(root, api):
    root.mkdir(parents=True, exist_ok=True)
    root.chmod(0o700)
    manifest_path = root / "manifest.json"
    manifest = read_json(manifest_path) if manifest_path.exists() else {}
    inventory = list_functions(api)
    assert inventory, "No regional functions found"
    private_json(root / "inventory.json", {"count": len(inventory), "functions": [f["name"].split("/")[-1] for f in inventory]})
    print(f"Inventory: {len(inventory)} deployed regional functions; read-only source downloads, no builds or model calls", flush=True)
    for function in inventory:
        name = function["name"].split("/")[-1]
        if name in manifest:
            assert manifest[name]["updateTime"] == function["updateTime"], name + ": deployment changed since snapshot"
            continue
        assert function.get("state") == "ACTIVE", name + ": finish existing operation first"
        raw = api.download(function["buildConfig"]["source"]["storageSource"])
        files = archive_files(raw)
        package = json.loads(files["package.json"])
        private_json(root / (name + "-before.json"), function)
        (root / (name + "-before.zip")).write_bytes(raw)
        (root / (name + "-before.zip")).chmod(0o600)
        dest = root / "sources" / name
        for path, data in files.items():
            target = dest / path
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)
            target.chmod(0o600)
        manifest[name] = {"updateTime": function["updateTime"], "originalArchiveSha256": digest(raw),
            "applicationHashes": application_hashes(files), "originalManifest": package,
            "originalLockSha256": digest(files["package-lock.json"]), "configurationSha256": digest(encoded(preserved_config(function))),
            "staged": False, "validated": False}
        private_json(manifest_path, manifest)
        print(name + f": snapshotted ({len(package.get('dependencies', {}))} runtime dependencies, {len(files)} files)", flush=True)
    groups = {}
    for name, item in manifest.items():
        groups.setdefault(digest(encoded(item["originalManifest"])), []).append(name)
    private_json(root / "manifest-groups.json", groups)
    print(f"Snapshot complete: {len(manifest)} functions, {len(groups)} unique deployed manifests", flush=True)


def tool_env():
    env = dict(os.environ)
    env["PATH"] = str(NODE.parent) + os.pathsep + env.get("PATH", "")
    env["npm_config_cache"] = str(REPO / "outputs/dependency-review-2026-11-20/npm-cache")
    return env


def npm(cwd, args, log, accepted=(0,)):
    process = subprocess.run([str(NODE), str(NPM), *args], cwd=cwd, env=tool_env(), capture_output=True, text=True)
    log.write_text(process.stdout + process.stderr)
    log.chmod(0o600)
    if process.returncode not in accepted:
        raise RuntimeError("npm " + args[0] + " failed; inspect " + str(log.relative_to(REPO)))
    return process


def verify_sources(root, name, item):
    dest = root / "sources" / name
    actual = {str(path.relative_to(dest)): digest(path.read_bytes()) for path in dest.rglob("*") if path.is_file()
        and str(path.relative_to(dest)) not in ("package.json", "package-lock.json")}
    assert actual == item["applicationHashes"], name + ": application source drift"
    raw = (root / (name + "-before.zip")).read_bytes()
    assert digest(raw) == item["originalArchiveSha256"], name + ": original archive drift"
    if item.get("staged"):
        assert digest((dest / "package.json").read_bytes()) == item["packageSha256"], name + ": manifest drift"
        assert digest((dest / "package-lock.json").read_bytes()) == item["lockSha256"], name + ": lock drift"


def stage(root, versions):
    selected = read_json(versions)
    manifest = read_json(root / "manifest.json")
    frozen = root / "selected-versions.json"
    if frozen.exists():
        assert read_json(frozen) == selected, "Selected versions changed after lock staging; use a new release directory"
    private_json(frozen, selected)
    assert subprocess.check_output([str(NODE), "--version"], text=True).strip() == "v22.23.4"
    assert subprocess.check_output([str(NODE), str(NPM), "--version"], text=True).strip() == "12.2.1"
    for name, item in manifest.items():
        verify_sources(root, name, item)
        if item.get("staged"):
            continue
        package, changes = refreshed_manifest(item["originalManifest"], selected)
        identity = digest(encoded(package))
        tree = root / "trees" / identity
        tree.mkdir(parents=True, exist_ok=True)
        tree_package = tree / "package.json"
        tree_package.write_text(json.dumps(package, indent=2) + "\n")
        lock = tree / "package-lock.json"
        if not (tree / "locked.json").exists():
            # Generate once per unique manifest; npm resolves current supported transitives.
            # No canonical application source or dependencies enter this tree.
            npm(tree, ["install", "--package-lock-only", "--ignore-scripts", "--no-audit", "--no-fund"], tree / "lock.log")
            private_json(tree / "locked.json", {"packageSha256": digest(tree_package.read_bytes()), "lockSha256": digest(lock.read_bytes())})
        locked = read_json(tree / "locked.json")
        assert locked["packageSha256"] == digest(tree_package.read_bytes())
        assert locked["lockSha256"] == digest(lock.read_bytes())
        dest = root / "sources" / name
        (dest / "package.json").write_bytes(tree_package.read_bytes())
        (dest / "package-lock.json").write_bytes(lock.read_bytes())
        item.update({"tree": identity, "changes": changes, "staged": True, "validated": False,
            "packageSha256": digest(tree_package.read_bytes()), "lockSha256": digest(lock.read_bytes())})
        verify_sources(root, name, item)
        private_json(root / "manifest.json", manifest)
        print(name + ": dependency inputs frozen, original application intact", flush=True)


def validate(root):
    manifest = read_json(root / "manifest.json")
    assert all(item.get("staged") for item in manifest.values()), "Stage all locks first"
    validated_trees = set()
    for name, item in manifest.items():
        verify_sources(root, name, item)
        tree = root / "trees" / item["tree"]
        if item["tree"] not in validated_trees:
            npm(tree, ["ci", "--ignore-scripts", "--no-audit", "--no-fund"], tree / "install.log")
            for args, log in [(["audit", "--json"], "audit.json"), (["audit", "--omit=dev", "--json"], "audit-runtime.json")]:
                npm(tree, args, tree / log, accepted=(0, 1))
                assert "error" not in read_json(tree / log), "Audit unavailable: " + item["tree"]
            npm(tree, ["ls", "--all", "--json"], tree / "dependency-tree.json")
            validated_trees.add(item["tree"])
        dest = root / "builds" / name
        if dest.exists():
            shutil.rmtree(dest)
        shutil.copytree(root / "sources" / name, dest)
        (dest / "node_modules").symlink_to(tree / "node_modules", target_is_directory=True)
        package = read_json(dest / "package.json")
        if "build" in package.get("scripts", {}):
            npm(dest, ["run", "build"], root / (name + "-build.log"))
        else:
            # Already-compiled isolated functions may have no build script.
            entry = package.get("main", "index.js")
            assert (dest / entry).is_file(), name + ": no build script and missing main"
            process = subprocess.run([str(NODE), "--check", entry], cwd=dest, env=tool_env(), capture_output=True, text=True)
            (root / (name + "-build.log")).write_text(process.stdout + process.stderr)
            assert process.returncode == 0, name + ": entrypoint syntax check failed"
        verify_sources(root, name, item)
        item["validated"] = True
        private_json(root / "manifest.json", manifest)
        print(name + ": preserved production source builds", flush=True)


def release_archive(root, name, item):
    verify_sources(root, name, item)
    original = (root / (name + "-before.zip")).read_bytes()
    output = io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(original)) as source, zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED) as target:
        for entry in source.infolist():
            data = (root / "sources" / name / entry.filename).read_bytes() if entry.filename in ("package.json", "package-lock.json") else source.read(entry)
            target.writestr(entry, data)
    payload = output.getvalue()
    assert application_hashes(archive_files(payload)) == item["applicationHashes"], name + ": release changes application source"
    return payload


def deploy(root, api, names, execute=False):
    assert execute, "Deployment requires explicit --execute after parent release approval"
    assert 1 <= len(names) <= 3 and len(set(names)) == len(names), "Select one to three unique functions per batch"
    manifest = read_json(root / "manifest.json")
    assert all(item.get("validated") for item in manifest.values()), "Validate every function first"
    operations_path = root / "operations.json"
    operations = read_json(operations_path) if operations_path.exists() else {}
    in_flight = sum(not api.json("https://cloudfunctions.googleapis.com/v2/" + item["operation"]).get("done")
        for item in operations.values())
    assert in_flight + sum(name not in operations for name in names) <= 3, "Regional release batch is still active"
    # Preflight the whole batch before uploading anything.
    for name in names:
        assert name in manifest, "Unknown function"
        if name in operations:
            continue
        current = api.json(BASE + "/functions/" + name)
        assert current["updateTime"] == manifest[name]["updateTime"], name + ": concurrent deployment; resnapshot"
        assert current.get("state") == "ACTIVE", name + ": function is not active"
        assert digest(encoded(preserved_config(current))) == manifest[name]["configurationSha256"], name + ": configuration drift"
        verify_sources(root, name, manifest[name])
    for name in names:
        if name in operations:
            continue
        payload = release_archive(root, name, manifest[name])
        (root / (name + "-release.zip")).write_bytes(payload)
        upload = api.json(BASE + "/functions:generateUploadUrl", {})
        request = urllib.request.Request(upload["uploadUrl"], data=payload, method="PUT", headers={"Content-Type": "application/zip"})
        with urllib.request.urlopen(request, timeout=180) as response:
            assert response.status == 200
        # Repeat optimistic guard immediately before the only production mutation.
        current = api.json(BASE + "/functions/" + name)
        assert current["updateTime"] == manifest[name]["updateTime"], name + ": deployment changed during upload"
        operation = api.json(BASE + "/functions/" + name + "?updateMask=buildConfig.source",
            {"buildConfig": {"source": {"storageSource": upload["storageSource"]}}}, "PATCH")
        operations[name] = {"operation": operation["name"], "releaseSha256": digest(payload), "startedAt": time.time()}
        private_json(operations_path, operations)
        print(name + ": dependency-only update started", flush=True)


def check(root, api, names=None):
    manifest = read_json(root / "manifest.json")
    operations = read_json(root / "operations.json")
    result_path = root / "verification.json"
    result = read_json(result_path) if result_path.exists() else {}
    for name, item in operations.items():
        if names is not None and name not in names:
            continue
        operation = api.json("https://cloudfunctions.googleapis.com/v2/" + item["operation"])
        if operation.get("error"):
            private_json(root / (name + "-operation-error.json"), operation)
            raise RuntimeError(name + ": update failed; inspect private operation evidence")
        if not operation.get("done"):
            result[name] = {"state": "BUILDING"}
            continue
        after = api.json(BASE + "/functions/" + name)
        assert after.get("state") == "ACTIVE", name + ": function is not active"
        assert digest(encoded(preserved_config(after))) == manifest[name]["configurationSha256"], name + ": configuration or trigger changed"
        # Verify the served source artifact, including every original application byte.
        deployed_archive = api.download(after["buildConfig"]["source"]["storageSource"])
        files = archive_files(deployed_archive)
        assert application_hashes(files) == manifest[name]["applicationHashes"], name + ": deployed application drift"
        assert digest(files["package.json"]) == manifest[name]["packageSha256"]
        assert digest(files["package-lock.json"]) == manifest[name]["lockSha256"]
        private_json(root / (name + "-after.json"), after)
        result[name] = {"state": "ACTIVE", "configurationPreserved": True, "applicationPreserved": True,
            "revision": after.get("serviceConfig", {}).get("revision"), "build": after.get("buildConfig", {}).get("build"),
            "deployedSourceArchiveSha256": digest(deployed_archive), "packageSha256": manifest[name]["packageSha256"],
            "lockSha256": manifest[name]["lockSha256"], "applicationHashesSha256": digest(encoded(manifest[name]["applicationHashes"]))}
    private_json(result_path, result)
    print(json.dumps(result, indent=2))


def main():
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=["prepare", "stage", "validate", "deploy", "check"])
    parser.add_argument("names", nargs="*")
    parser.add_argument("--root", type=Path, default=ROOT)
    parser.add_argument("--versions", type=Path, default=VERSIONS)
    parser.add_argument("--execute", action="store_true")
    args = parser.parse_intermixed_args()
    args.root = args.root.resolve()
    args.root.mkdir(parents=True, exist_ok=True)
    args.root.chmod(0o700)
    # Prevent simultaneous staging/deployment commands from overwriting receipts.
    with (args.root / ".release.lock").open("w") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError as error:
            raise RuntimeError("Another release command is active in this directory") from error
        if args.command == "prepare": prepare(args.root, Api())
        elif args.command == "stage": stage(args.root, args.versions.resolve())
        elif args.command == "validate": validate(args.root)
        elif args.command == "deploy": deploy(args.root, Api(), args.names, args.execute)
        elif args.command == "check": check(args.root, Api(), args.names or None)


if __name__ == "__main__":
    main()
