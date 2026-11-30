from pathlib import Path

p = Path("frontend/src/App.tsx")
raw = p.read_text()

drop = {
    "{bloodPageOpen ? (",
    '<div style={{ minHeight: "90vh", background: "#06121e" }}>',
    "<BloodQuickPage />",
    ") : (",
    "<>",
    "</>",
    ")}",
}

lines = [l for l in raw.splitlines() if l.strip() not in drop]
s = "\n".join(lines) + "\n"

fn = s.find("export default function App()")
ret = s.rfind("\n  return (", fn if fn != -1 else 0)
helper = s.find("\n// UI polish helper", ret if ret != -1 else 0)

if ret != -1:
    op = s.find("(", ret)
    gt = s.find(">", op) if op != -1 else -1
    end_zone = s[gt + 1 : helper] if (gt != -1 and helper != -1) else ""
    lc = max(end_zone.rfind("</div>"), end_zone.rfind("</section>"))
    if gt != -1 and lc != -1:
        tlen = len("</div>") if end_zone.rfind("</div>") == lc else len("</section>")
        a, b = gt + 1, gt + 1 + lc + tlen
        s = (
            s[:a]
            + '\n      {bloodPageOpen ? (<div style={{ minHeight: "90vh", background: "#06121e" }}><BloodQuickPage /></div>) : (<>'
            + s[a:b]
            + "\n      </>)}"
            + s[b:]
        )

p.write_text(s)
print("Successfully updated App.tsx")
