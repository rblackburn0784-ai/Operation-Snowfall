"""Production shell must not expose the shared QA interface to live players."""
from html.parser import HTMLParser
from pathlib import Path

from snowfall.platform.official_event import official_shell


STATIC = Path(__file__).resolve().parents[1] / "src/snowfall/platform/static"


class ShellText(HTMLParser):
    """Check the server-side retirement boundary, independent of JS toggles."""
    void = {"area", "base", "br", "col", "embed", "hr", "img", "input",
            "link", "meta", "param", "source", "track", "wbr"}

    def __init__(self):
        super().__init__()
        self.stack = []
        self.retired = set()
        self.text = []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        own = a.get("data-retired-control") == "true"
        hidden = own or any(item[1] for item in self.stack)
        if own and a.get("id"):
            assert "inert" in a
            self.retired.add(a["id"])
        if tag not in self.void:
            self.stack.append((tag, hidden or tag in {"script", "style"}))

    def handle_endtag(self, tag):
        for index in range(len(self.stack)-1, -1, -1):
            if self.stack[index][0] == tag:
                del self.stack[index:]
                break

    def handle_data(self, data):
        if not any(item[1] for item in self.stack):
            self.text.append(data)


def test_official_interface_retires_qa_controls_and_keeps_live_game():
    raw = (STATIC / "index.html").read_text(encoding="utf-8")
    shell = official_shell(raw)
    parsed = ShellText()
    parsed.feed(shell)
    visible = " ".join(parsed.text)
    for marker in ("QA EDITION", "Advanced QA verification", "Test Lab 2.0",
                   "Restart QA Event", "No real prizes in staging",
                   "Copy bot test-status command", "Sign in to staging",
                   "Closed Alpha — Progress Will Be Reset",
                   "Link Discord account", "Classic Arcade · Discord-shared games"):
        assert marker not in visible, marker
    for item in ("staffLifecycle", "qaLoginTools", "crossPlatformPanel",
                 "wardrobeStudio", "arcadeLobby", "arcadePractice",
                 "privateLoginForm", "discordDiscardPanel"):
        assert item in parsed.retired
    for item in ("winterHustlePanel", "arcadeHub", "arcadeBoard",
                 "staffPlayerSearchForm", "staffExportDiagnostics", "rcPlayerForms"):
        assert f'id="{item}"' in shell
        assert item not in parsed.retired
    assert "RADIO SNOWFALL · CHRISTMAS EDITION" in visible
    assert 'body[data-official-event] [data-retired-control]{display:none!important}' in (
        STATIC / "app.css").read_text(encoding="utf-8")
    assert 'data-retired-control="true"' not in raw
