import re
import subprocess
from pathlib import Path

OCR = Path(__file__).parent
ROOT = OCR.parent


def python_version():
    return (OCR / ".python-version").read_text().strip()


def test_dockerfile_default_python_matches_version_file():
    dockerfile = (OCR / "Dockerfile").read_text()
    assert f"ARG PYTHON_VERSION={python_version()}\n" in dockerfile
    assert "FROM python:${PYTHON_VERSION}-" in dockerfile


def test_ci_reads_python_version_from_file_and_installs_requirements():
    ci = (ROOT / ".github/workflows/ci.yml").read_text()
    assert "python-version-file: ocr/.python-version" in ci
    assert "pip install -r ocr/requirements-dev.txt" in ci
    assert "opencv-python-headless" not in ci


def test_requirements_share_pinned_base():
    base = (OCR / "requirements-base.txt").read_text()
    assert re.search(r"^numpy==\d", base, re.M)
    assert re.search(r"^opencv-contrib-python==\d", base, re.M)
    for name in ("requirements.txt", "requirements-dev.txt"):
        assert "-r requirements-base.txt" in (OCR / name).read_text()


def test_dockerfile_copies_base_requirements():
    assert "requirements-base.txt" in (OCR / "Dockerfile").read_text()


def test_python_caches_are_ignored_and_untracked():
    ignore = (ROOT / ".gitignore").read_text().split()
    assert {"__pycache__", "*.pyc", ".venv"} <= set(ignore)
    tracked = subprocess.run(
        ["git", "ls-files", "ocr"], cwd=ROOT, capture_output=True, text=True
    ).stdout
    assert ".pyc" not in tracked
