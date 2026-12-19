"""GUI-independent PE dependency closure tests. GPLv2."""
import importlib.util
from pathlib import Path
import tempfile
import unittest

ROOT = Path(__file__).resolve().parent.parent
SPEC = importlib.util.spec_from_file_location("windows_packager", ROOT / "scripts/package-windows.py")
PACKAGE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(PACKAGE)


class WindowsPackagingTest(unittest.TestCase):
    def test_pe_import_parser(self):
        self.assertEqual(PACKAGE.pe_imports(" DLL Name: KERNEL32.dll\n DLL Name: SDL2.dll\n"), ["KERNEL32.dll", "SDL2.dll"])
        for invalid in ("../bad.dll", "C:\\bad.dll", "sub/bad.dll"):
            with self.assertRaises(RuntimeError):
                PACKAGE.pe_imports("DLL Name: " + invalid)

    def test_transitive_dlls_cycles_system_and_missing(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            prefix, system = root / "ucrt64", root / "System32"
            (prefix / "bin").mkdir(parents=True)
            system.mkdir()
            (system / "kernel32.dll").touch()
            exe = root / "editor.exe"
            exe.touch()
            for name in ("a.dll", "b.dll"):
                (prefix / "bin" / name).touch()
            imports = {"editor.exe": ["A.dll", "kernel32.dll", "api-ms-win-test.dll"], "a.dll": ["b.dll"], "b.dll": ["a.dll"]}
            binaries = PACKAGE.dll_closure(exe, prefix, lambda p: imports[p.name], system)
            self.assertEqual({p.name for p in binaries}, {"editor.exe", "a.dll", "b.dll"})
            imports["b.dll"].append("not-installed.dll")
            with self.assertRaisesRegex(RuntimeError, "Unresolved runtime DLL"):
                PACKAGE.dll_closure(exe, prefix, lambda p: imports[p.name], system)

    def test_release_uses_only_selected_libraries(self):
        overlay = Path("custom")
        binaries = [overlay / "bin" / name for name in
                    ("libfreetype-6.dll", "libcurl-4.dll", "libarchive.dll", "SDL2_image.dll")]
        binaries.extend(Path("ucrt64/bin") / name for name in ("SDL2.dll", "libstdc++-6.dll", "libz-1.dll", "libtinyxml2.dll", "libiconv-2.dll"))
        owners = {p.name.lower(): "test-package" for p in binaries}
        PACKAGE.check_release_dlls(binaries, overlay, owners)
        with self.assertRaisesRegex(RuntimeError, "Unexpected runtime"):
            PACKAGE.check_release_dlls(binaries, overlay, {})
        with self.assertRaisesRegex(RuntimeError, "Missing release"):
            PACKAGE.check_release_dlls(binaries[1:], overlay, owners)
        for extra in ("ucrt64/bin/libcurl-4.dll", "ucrt64/bin/unknown.dll", "custom/bin/unknown.dll"):
            with self.assertRaisesRegex(RuntimeError, "Unexpected runtime"):
                PACKAGE.check_release_dlls([*binaries, Path(extra)], overlay, owners)

    def test_ucrt_runtime_ownership(self):
        with tempfile.TemporaryDirectory() as directory:
            prefix = Path(directory) / "ucrt64"
            for package, dll in (("zlib", "libz-1.dll"), ("other", "libpng16-16.dll")):
                name = "mingw-w64-ucrt-x86_64-" + package
                record = prefix.parent / "var/lib/pacman/local" / (name + "-1.0-1")
                record.mkdir(parents=True)
                (record / "desc").write_text(f"%NAME%\n{name}\n\n%VERSION%\n1.0-1\n")
                (record / "files").write_text(f"%FILES%\nucrt64/bin/{dll}\nucrt64/include/example.h\n")
            self.assertEqual(PACKAGE.runtime_owners(prefix), {"libz-1.dll": "mingw-w64-ucrt-x86_64-zlib"})

    def test_overlay_takes_precedence_over_generic_runtime(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            prefix, overlay = root / "ucrt64", root / "release"
            for location in (prefix, overlay):
                (location / "bin").mkdir(parents=True)
                (location / "bin/libcurl-4.dll").touch()
            exe = root / "editor.exe"
            def inspect(path):
                return ["libcurl-4.dll"] if path == exe else []
            result = PACKAGE.dll_closure(exe, prefix, inspect, root, overlay)
            self.assertEqual(result, [exe, overlay / "bin/libcurl-4.dll"])
