"""Focused synthetic release checks. No network, services or production data."""
import hashlib
import io
import os
from pathlib import Path
import shutil
import tarfile
import tempfile
import unittest

from assemble import assemble, git


class Release(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.addCleanup(os.chdir, Path.cwd())
        os.chdir(work.name)
        Path("deploy").mkdir()
        shutil.copy(Path(__file__).resolve().with_name("targets.sh"), "deploy")
        git("init", "-q")
        self.base = self.commit("apps/api/migrations/001.sql", "select 1")
        self.previous, self.digest = self.archive(self.base, ["api", "web"], "old")

    def commit(self, path, data="modified"):
        file = Path(path)
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text(data)
        git("add", path)
        git("-c", "user.name=Test", "-c", "user.email=test@example.invalid", "commit", "-qm", "fixture")
        return git("rev-parse", "HEAD")

    def archive(self, rev, targets, label="new", extra=None):
        path = Path(label + ".tar.gz")
        files = {"source-tree": git("rev-parse", rev + "^{tree}")}
        if "api" in targets:
            for js in ("main", "worker", "migrate"):
                files[f"apps/api/dist/{js}.js"] = label
            files["apps/api/dist/migrations/001.sql"] = "select 1"
        if "web" in targets:
            files["apps/web/dist/index.html"] = label
        files.update(extra or {})
        with tarfile.open(path, "w:gz") as archive:
            for name, text in files.items():
                entry = tarfile.TarInfo(name)
                entry.size = len(text)
                archive.addfile(entry, io.BytesIO(text.encode()))
        return path, hashlib.sha256(path.read_bytes()).hexdigest()

    def promote(self, head, candidate, prior=None):
        assemble(self.base, head, *candidate, Path("result"), *(prior or (self.previous, self.digest)))

    def check_target(self, changed, reused):
        head = self.commit(f"apps/{changed}/src/feature")
        candidate = self.archive(head, [changed])
        self.promote(head, candidate)
        with tarfile.open("result") as result:
            paths = {"api": "apps/api/dist/main.js", "web": "apps/web/dist/index.html"}
            self.assertEqual(result.extractfile(paths[changed]).read(), b"new")
            self.assertEqual(result.extractfile(paths[reused]).read(), b"old")

    def test_api(self):
        self.check_target("api", "web")

    def test_web(self):
        self.check_target("web", "api")

    def test_shared(self):
        head = self.commit("packages/shared/src/example")
        candidate = self.archive(head, ["api", "web"])
        self.promote(head, candidate)
        self.assertEqual(Path("result").read_bytes(), candidate[0].read_bytes())

    def test_lockfile_requires_both(self):
        head = self.commit("pnpm-lock.yaml")
        with self.assertRaises((ValueError, FileNotFoundError)):
            self.promote(head, self.archive(head, ["api"]))

    def test_reject_stale_prior_or_corrupt_digest(self):
        head = self.commit("apps/api/src/example")
        candidate = self.archive(head, ["api"])
        for prior in [(self.previous, "wrong"), self.archive(head, ["api", "web"], "stale")]:
            with self.assertRaises(ValueError):
                self.promote(head, candidate, prior)

    def test_reject_unexpected_members(self):
        head = self.commit("apps/api/src/example")
        for name in ["apps/api/dist/../oops", "apps/web/dist/index.html", "apps/api/dist/migrations/001.sql"]:
            with self.assertRaises(ValueError):
                self.promote(head, self.archive(head, ["api"], extra={name: "oops"}))


class Helpers(unittest.TestCase):
    """deploy.sh and activate.sh must pin the same migration transition."""

    def test_pinned_migrations_agree(self):
        import re
        here = Path(__file__).resolve().parent
        deploy = (here / "deploy.sh").read_text()
        activate = (here / "activate.sh").read_text()
        pinned = lambda text: re.findall(r"^([0-9a-f]{64})  (?:apps/api/migrations/)?(\d{4}_\w+\.sql)$", text, re.M)
        sent, applied = pinned(deploy), pinned(activate)
        self.assertTrue(sent)
        self.assertEqual(sent, applied)
        names = [name for _, name in applied]
        loop = re.search(r"for f in ((?:\d{4}_\w+\.sql ?)+); do", activate).group(1).split()
        self.assertEqual(loop, names)
        before, count = re.search(r'test "\$before:\$count" = (\d+):(\d+)', activate).groups()
        self.assertEqual(int(count) - int(before), len(names))
        self.assertEqual(int(names[0][:4]), int(before) + 1)


if __name__ == "__main__":
    unittest.main()
