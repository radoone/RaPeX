"""Offline safety tests for dependency-only release orchestration."""
import importlib.util
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import zipfile

SPEC = importlib.util.spec_from_file_location("dependency_refresh", Path(__file__).resolve().parents[1] / "scripts/scoped-dependency-refresh.py")
release = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(release)


def archive(files):
    output = io.BytesIO()
    with zipfile.ZipFile(output, "w") as zipped:
        for name, data in files.items():
            zipped.writestr(name, data)
    return output.getvalue()


def fixture(root):
    before = {"name": release.BASE + "/functions/minimal", "updateTime": "before", "state": "ACTIVE",
        "buildConfig": {"runtime": "nodejs22", "entryPoint": "minimal", "source": {"storageSource": {"bucket": "b", "object": "o"}}},
        "serviceConfig": {"revision": "old", "availableMemory": "256M", "timeoutSeconds": 60,
            "maxInstanceCount": 1, "environmentVariables": {"PRIVATE": "not-for-console"}},
        "eventTrigger": {"eventType": "fixture", "eventFilters": [{"attribute": "topic", "value": "private"}]}}
    package = {"name": "minimal", "main": "lib/index.js", "engines": {"node": "22"},
        "dependencies": {"firebase-admin": "14.5.0"}, "scripts": {"build": "tsc"}}
    files = {"package.json": json.dumps(package).encode(), "package-lock.json": b'{"before":true}',
        "src/index.ts": b'export const unchanged = 1;', "lib/index.js": b'export const unchanged = 1;',
        ".env.fixture": b'PRIVATE=not-for-console', "prompts/example.prompt": b'unchanged prompt'}
    original = archive(files)
    name = "minimal"
    (root / (name + "-before.zip")).write_bytes(original)
    dest = root / "sources" / name
    for key, value in files.items():
        path = dest / key
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(value)
    updated, _ = release.refreshed_manifest(package, {"firebase-admin": "14.5.1"})
    (dest / "package.json").write_text(json.dumps(updated))
    (dest / "package-lock.json").write_text('{"after":true}')
    item = {"originalArchiveSha256": release.digest(original), "applicationHashes": release.application_hashes(files),
        "configurationSha256": release.digest(release.encoded(release.preserved_config(before))),
        "updateTime": before["updateTime"], "staged": True, "validated": True,
        "packageSha256": release.digest((dest / "package.json").read_bytes()),
        "lockSha256": release.digest((dest / "package-lock.json").read_bytes())}
    release.private_json(root / "manifest.json", {name: item})
    return before, files, item


class DependencyRefreshTests(unittest.TestCase):
    def test_inventory_follows_all_pages(self):
        class Api:
            def __init__(self): self.urls = []
            def json(self, url):
                self.urls.append(url)
                return {"functions": [{"name": "second"}]} if "pageToken=" in url else {
                    "functions": [{"name": "first"}], "nextPageToken": "next/encoded"}
        api = Api()
        self.assertEqual(release.list_functions(api), [{"name": "first"}, {"name": "second"}])
        self.assertIn("next%2Fencoded", api.urls[1])

    def test_manifest_never_spreads_dependencies_or_changes_scripts_runtime(self):
        before = {"dependencies": {"firebase-admin": "14.5.0"}, "scripts": {"build": "custom"},
            "engines": {"node": "22"}, "main": "unchanged.js", "overrides": {"minimatch@>=9.0.0": "11.0.1"}}
        after, _ = release.refreshed_manifest(before, {"firebase-admin": "14.5.1", "genkit": "1.44.0", "minimatch": "11.0.9"})
        self.assertEqual(after["dependencies"], {"firebase-admin": "14.5.1"})
        self.assertEqual(after["scripts"], before["scripts"])
        self.assertEqual(after["engines"], before["engines"])
        self.assertEqual(after["main"], before["main"])
        self.assertEqual(after["overrides"], {"minimatch@>=9.0.0": "11.0.9"})

    def test_peer_contracts_are_not_rewritten(self):
        before = {"peerDependencies": {"typescript": ">=4 <6.1"}, "optionalDependencies": {"firebase-admin": "14.5.0"}}
        after, _ = release.refreshed_manifest(before, {"typescript": "7.0.2", "firebase-admin": "14.5.1"})
        self.assertEqual(after["peerDependencies"], before["peerDependencies"])
        self.assertEqual(after["optionalDependencies"]["firebase-admin"], "14.5.1")

    def test_unknown_dependencies_stop_for_explicit_selection(self):
        with self.assertRaisesRegex(ValueError, "No selected version"):
            release.refreshed_manifest({"dependencies": {"unexpected": "1.0.0"}}, {})

    def test_archive_keeps_all_original_application_bytes_and_only_changes_two_files(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            _, files, item = fixture(root)
            after = release.archive_files(release.release_archive(root, "minimal", item))
            self.assertEqual(set(after), set(files))
            self.assertEqual(release.application_hashes(after), release.application_hashes(files))
            self.assertNotEqual(after["package.json"], files["package.json"])
            self.assertNotEqual(after["package-lock.json"], files["package-lock.json"])

    def test_path_traversal_and_duplicate_archives_are_rejected(self):
        with self.assertRaisesRegex(ValueError, "Unsafe"):
            release.archive_files(archive({"../outside": b"no"}))
        raw = io.BytesIO()
        with zipfile.ZipFile(raw, "w") as zipped:
            zipped.writestr("package.json", "{}")
            zipped.writestr("package.json", "{}")
        with self.assertRaisesRegex(ValueError, "duplicate"):
            release.archive_files(raw.getvalue())

    def test_source_or_lock_drift_blocks_release(self):
        for changed in ("src/index.ts", "package-lock.json"):
            with self.subTest(changed=changed), tempfile.TemporaryDirectory() as directory:
                root = Path(directory)
                _, _, item = fixture(root)
                (root / "sources/minimal" / changed).write_text("changed")
                with self.assertRaises(AssertionError):
                    release.release_archive(root, "minimal", item)

    def test_complete_configuration_parity_ignores_only_generated_outputs(self):
        with tempfile.TemporaryDirectory() as directory:
            before, _, _ = fixture(Path(directory))
            after = json.loads(json.dumps(before))
            after["serviceConfig"]["revision"] = "new"
            after["updateTime"] = "after"
            after["buildConfig"]["build"] = "new-build"
            after["buildConfig"]["source"] = {"new": "source"}
            self.assertEqual(release.preserved_config(before), release.preserved_config(after))
            for field, value in [("maxInstanceCount", 2), ("minInstanceCount", 1), ("timeoutSeconds", 120), ("serviceAccountEmail", "other")]:
                changed = json.loads(json.dumps(after))
                changed["serviceConfig"][field] = value
                self.assertNotEqual(release.preserved_config(before), release.preserved_config(changed))

    def test_deploy_requires_explicit_execution_and_bounded_batches(self):
        with self.assertRaisesRegex(AssertionError, "explicit"):
            release.deploy(Path("unused"), None, ["minimal"])
        with self.assertRaisesRegex(AssertionError, "one to three"):
            release.deploy(Path("unused"), None, ["a", "b", "c", "d"], True)

    def test_cli_accepts_documented_execute_before_names_without_network(self):
        with tempfile.TemporaryDirectory() as directory, patch.object(release, "deploy") as deploy:
            with patch("sys.argv", ["helper", "deploy", "--execute", "minimal", "--root", directory]):
                release.main()
            self.assertEqual(deploy.call_args.args[2:], (["minimal"], True))

    def test_deploy_only_updates_build_source_and_preserves_rollback_snapshot(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            before, _, _ = fixture(root)
            class Api:
                def __init__(self): self.calls = []
                def json(self, url, body=None, method=None):
                    self.calls.append((url, body, method))
                    if url.endswith("generateUploadUrl"): return {"uploadUrl": "https://upload.invalid", "storageSource": {"bucket": "new", "object": "new"}}
                    if method == "PATCH": return {"name": "operations/fixture"}
                    return before
            class Upload:
                status = 200
                def __enter__(self): return self
                def __exit__(self, *args): pass
            api = Api()
            with patch.object(release.urllib.request, "urlopen", return_value=Upload()):
                release.deploy(root, api, ["minimal"], True)
            patches = [item for item in api.calls if item[2] == "PATCH"]
            self.assertEqual(len(patches), 1)
            self.assertTrue(patches[0][0].endswith("?updateMask=buildConfig.source"))
            self.assertEqual(set(patches[0][1]), {"buildConfig"})
            self.assertTrue((root / "minimal-before.zip").exists())


if __name__ == "__main__":
    unittest.main()
