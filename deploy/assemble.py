"""Verify exact CI output and fill untouched targets from the last promoted archive."""
import argparse
import hashlib
from pathlib import Path
import subprocess
import tarfile
import tempfile

TARGETS = {"api", "web"}


def git(*args):
    return subprocess.check_output(["git", *args], text=True).strip()


def unpack(path, digest, tree, expected, dest):
    if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
        raise ValueError("archive checksum mismatch")
    seen = set()
    with tarfile.open(path, "r:gz") as archive:
        for entry in archive:
            name = entry.name
            if not (entry.isfile() or entry.isdir()) or name in seen:
                raise ValueError("unexpected archive member")
            if name != "source-tree":
                parts = name.split("/")
                if (len(parts) < 3 or parts[0] != "apps" or parts[1] not in expected
                        or parts[2] != "dist" or {"", ".", ".."}.intersection(parts)):
                    raise ValueError("unexpected target or path")
            seen.add(name)
            archive.extract(entry, dest, filter="data")
    if (dest / "source-tree").read_text().strip() != tree:
        raise ValueError("source tree mismatch")
    for target in expected:
        for entry in (["main.js", "worker.js", "migrate.js"] if target == "api" else ["index.html"]):
            if not (dest / "apps" / target / "dist" / entry).stat().st_size:
                raise ValueError("empty entry point")


def assemble(base, head, candidate, digest, output, previous=None, previous_digest=None):
    flags = subprocess.check_output(["bash", "deploy/targets.sh", base, head], text=True)
    changed = {key for key in TARGETS if f"{key}=1" in flags.splitlines()}
    if not changed:
        raise ValueError("no changed target")
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        new = root / "new"
        old = root / "old"
        unpack(candidate, digest, git("rev-parse", head + "^{tree}"), changed, new)
        if changed != TARGETS:
            if not previous or not previous_digest:
                raise ValueError("verified previous archive required")
            unpack(previous, previous_digest, git("rev-parse", base + "^{tree}"), TARGETS, old)
            for target in TARGETS - changed:
                (old / "apps" / target).rename(new / "apps" / target)
        # Compare the complete SQL inventory to the reviewed commit before merging.
        migrations = "apps/api/migrations"
        sql = new / "apps/api/dist/migrations"
        names = git("ls-tree", "--name-only", head + ":" + migrations).splitlines()
        if not names or sorted(p.name for p in sql.iterdir()) != sorted(names):
            raise ValueError("migration inventory mismatch")
        for name in names:
            if git("rev-parse", f"{head}:{migrations}/{name}") != git("hash-object", str(sql / name)):
                raise ValueError("migration content mismatch")
        if changed == TARGETS:
            with output.open("xb") as out:
                out.write(candidate.read_bytes())
        else:
            with tarfile.open(output, "x:gz") as out:
                for name in ["source-tree", "apps/api/dist", "apps/web/dist"]:
                    out.add(new / name, arcname=name)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for arg in ("base", "head", "candidate", "digest", "output"):
        parser.add_argument(arg, type=Path if arg in ("candidate", "output") else str)
    parser.add_argument("--previous", type=Path)
    parser.add_argument("--previous-digest")
    assemble(**vars(parser.parse_args()))
