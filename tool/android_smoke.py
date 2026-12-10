"""Exercise the Android APK through its actual accessibility tree."""
import os
import re
import subprocess
import time
from xml.etree import ElementTree

ADB = os.environ.get("ADB", "adb")
PACKAGE = "dev.yunusemrekaya.islandlink"
SCREEN = "/sdcard/island-link-smoke.xml"


def adb(*args):
    return subprocess.check_output([ADB, *args], text=True, encoding="utf-8", timeout=18)


def dimensions():
    sizes = re.findall(r"(\d+)x(\d+)", adb("shell", "wm", "size"))
    return tuple(map(int, sizes[-1]))


def swipe(direction):
    width, height = dimensions()
    start, end = (height * 3 // 4, height * 2 // 5) if direction > 0 else (height * 2 // 5, height * 3 // 4)
    adb("shell", "input", "swipe", str(width // 2), str(start), str(width // 2), str(end), "250")


def visible(label, scroll=0):
    last = []
    count = 0
    deadline = time.monotonic() + 45
    while time.monotonic() < deadline:
        try:
            output = adb("shell", "uiautomator", "dump", SCREEN)
            if "dumped" not in output:
                continue
            tree = ElementTree.fromstring(adb("shell", "cat", SCREEN))
            last = [(node.get("text"), node.get("content-desc"), node.get("bounds")) for node in tree.iter("node")]
            for text, description, bounds in last:
                if label in (text, description):
                    left, top, right, bottom = map(int, re.findall(r"\d+", bounds))
                    if right - left > 6 and bottom - top > 10:
                        return (left + right) // 2, (top + bottom) // 2
            if scroll and count < 5:
                swipe(scroll)
                count += 1
        except (subprocess.SubprocessError, ElementTree.ParseError):
            pass
        time.sleep(.35)
    raise AssertionError(f"Could not find {label!r}: {last}")


def tap(label, scroll=0):
    x, y = visible(label, scroll)
    adb("shell", "input", "tap", str(x), str(y))
    time.sleep(.4)


def start():
    adb("shell", "am", "start", "-W", "-n", PACKAGE + "/.MainActivity")


def main():
    start()
    tap("Pass and play", 1)
    visible("Tide to move")
    tap("E, Tide Harbor, Harbor, Tide", 1)
    tap("F, Juniper, Island", 1)
    tap("Build bridge", 1)
    visible("Ember to move", -1)
    tap("Replay", 1)
    visible("Starting position", 1)
    tap("Next move", 1)
    visible("Tide · E → F", -1)
    adb("shell", "am", "force-stop", PACKAGE)
    start()
    tap("Pass and play", 1)
    visible("Ember to move")
    adb("shell", "input", "keyevent", "4")
    tap("Settings", -1)
    tap("Türkçe", 1)
    tap("Koyu", 1)
    visible("Görünüm", -1)
    adb("shell", "input", "keyevent", "4")
    visible("Ada Hattı")
    print("Island Link Android verified bridge placement, replay, saved progress, Turkish and dark mode.")


if __name__ == "__main__":
    main()
