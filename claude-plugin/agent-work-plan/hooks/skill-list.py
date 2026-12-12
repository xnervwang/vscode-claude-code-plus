#!/usr/bin/env python3
# BSD 3-Clause License
# Copyright (c) 2026, Xnerv Wang
# All rights reserved.

"""Keep <session id>.skills beside the conversation's work plan for Agent Plus's shared skill search with skillfind.
When agentPlus.skillSearch is "auto", Agent Plus offers the search only if the conversation's file says "fits": false.

Agent Plus file format
----------------------

Agent Plus defines the fields: format (1), agent ("claude-code"), writtenAt (the write time), fits, why (one line of
English explaining fits), and skills. Each entry in skills has the skill's own name and the absolute path to its
SKILL.md. When the model invokes the skill by a different name, invoke gives that name, such as plugin:skill.

What the model received
-----------------------

Claude Code records the listing it sends the model in transcript attachments of type skill_listing. An attachment with
isInitial true lists all skills available to the model. Claude Code writes one when a process starts its first turn
and after compaction. Later attachments list only added or changed skills. Claude Code has already excluded disabled
skills, skills only the user can invoke, and skills turned off in skillOverrides.

Only the transcript shows what this conversation's model received. The rules for skillListingBudgetFraction and
skillListingMaxDescChars are compiled into the Claude Code binary and have changed between releases.

A listing line normally reads "- <name>: <description>". Claude Code can omit the description to meet its budget.
A line containing only "- <name>" makes fits false unless the user chose "name-only" for that skill in skillOverrides.
A "name-only" override is deliberate. A description ending in "…" also makes fits false if the skill's own SKILL.md
does not contain the displayed text. In that case Claude Code cut the description.

Where Claude Code loads skills
------------------------------

Skills outside plugins are looked for in the folders Claude Code reads, in its order. User skills are in the skills
folder under CLAUDE_CONFIG_DIR, which defaults to ~/.claude. Managed skills are in the platform's managed folder. For
project skills, Claude Code reads .claude/skills from the working folder up to and including its git root, nearest first,
stopping before the home folder.

For a plugin skill, the invocation name is plugin:skill. Each folder between the plugin's skills folder and the skill
adds a part to the name, as in plugin:folder:skill. The plugin manifest names the skills folder; the default is skills/.

Claude Code loads a directory marketplace plugin in place. Its root is the marketplace's installLocation joined with
the plugin's source in marketplace.json. The installPath in installed_plugins.json can point to a stale copy that
still exists on disk, so checking for SKILL.md there cannot establish which copy Claude Code loaded. For other
marketplaces, installPath in installed_plugins.json is the loaded root. This plugin's root is CLAUDE_PLUGIN_ROOT.

Skills without a matching SKILL.md have no entry in the file. Claude Code's bundled skills have no SKILL.md, and
legacy commands use .claude/commands/*.md.

Transcript and write limits
---------------------------

The hook runs on every message and at the end of every turn. A transcript can reach a gigabyte. The .skills-seen file
beside the work plan records the transcript, the byte offset read, and the listing so far. Each run reads only new
bytes, up to SCAN_MAX. On the first read, or if more than SCAN_MAX bytes have arrived, the hook searches the last
SCAN_MAX bytes for the newest complete listing. Changed skills alone cannot establish the full list. Without a
complete listing in that window, the hook writes no skills file until the next complete listing after compaction
or resume.

The hook replaces the skills file by renaming a temporary file only when content other than writtenAt changes.
It sends nothing to the model and writes nothing when the work plan is off. Failures are ignored so a hook that
runs on every message cannot interrupt the conversation.
"""
import datetime
import json
import os
import re
import sys

# Set before the import below: see inject-work-plan.py.
sys.dont_write_bytecode = not getattr(sys, "pycache_prefix", None)
# The script's folder on the import path: see inject-work-plan.py.
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from plan_path import (SKILLS_SEEN_SUFFIX, SKILLS_SUFFIX, open_tail, plan_file, read_payload, settings,  # noqa: E402
                       side_file, write_quietly)

FORMAT = 1
AGENT = "claude-code"
# The most of the transcript one run reads, backwards on a first look or forwards since the last one.
SCAN_MAX = 6 << 20
MARK = b'"skill_listing"'
ELLIPSIS = "\u2026"
NAME_ONLY = "name-only"
# Where Claude Code reads managed skills, by platform.
MANAGED = {
    "darwin": "/Library/Application Support/ClaudeCode",
    "win32": "C:\\Program Files\\ClaudeCode",
}
MANAGED_DEFAULT = "/etc/claude-code"


def config_dir():
    return os.environ.get("CLAUDE_CONFIG_DIR") or os.path.join(os.path.expanduser("~"), ".claude")


def load_json(path):
    try:
        with open(path, encoding="utf-8") as fh:
            return json.load(fh)
    except Exception:
        return None


def as_dict(value):
    return value if isinstance(value, dict) else {}


# ---- the listing in the transcript ----

def entries_of(attachment):
    """[(name, description or None)] in the order of the listing, or None when it cannot be read."""
    content, names = attachment.get("content"), attachment.get("names")
    if not isinstance(content, str):
        return None
    known = set(n for n in names if isinstance(n, str)) if isinstance(names, list) else None
    out = []
    for line in content.split("\n"):
        head = None
        if line.startswith("- "):
            body = line[2:]
            name, sep, rest = body.partition(": ")
            if not sep:
                name, rest = body, None
            if known is None or name in known:
                head = (name, rest)
        if head:
            out.append([head[0], head[1]])
        elif out and out[-1][1] is not None:
            # A description that runs onto more lines.
            out[-1][1] += "\n" + line
    return [(n, d) for n, d in out]


def listing_record(line):
    """The attachment of a skill_listing record of the main thread, or None."""
    if MARK not in line:
        return None
    try:
        rec = json.loads(line.decode("utf-8", "replace"))
    except Exception:
        return None
    if not isinstance(rec, dict) or rec.get("type") != "attachment" or rec.get("isSidechain"):
        return None
    att = rec.get("attachment")
    if not isinstance(att, dict) or att.get("type") != "skill_listing":
        return None
    return att


def apply(listing, att):
    """`listing` ({name: description}, in order) with one more listing record applied."""
    entries = entries_of(att)
    if entries is None:
        return listing
    if att.get("isInitial"):
        listing = {}
    elif listing is None:
        # Only the skills that changed, with no full listing to add them to.
        return None
    else:
        listing = dict(listing)
    for name, desc in entries:
        listing[name] = desc
    return listing


def complete_lines(data):
    """The whole lines in `data` and how many bytes they take; a last line still being written is left for later."""
    end = data.rfind(b"\n")
    if end < 0:
        return [], 0
    return data[:end].split(b"\n"), end + 1


def scan(transcript, seen):
    """The newest listing and the state to keep: (listing or None, new state)."""
    tail = open_tail(transcript)
    if tail is None:
        return None, seen
    size = tail.size
    same = isinstance(seen, dict) and seen.get("transcript") == transcript
    listing = None
    if same and isinstance(seen.get("listing"), list):
        listing = {}
        for pair in seen["listing"]:
            if isinstance(pair, list) and len(pair) == 2 and isinstance(pair[0], str):
                listing[pair[0]] = pair[1] if isinstance(pair[1], str) else None
    offset = seen.get("offset") if same else None
    if isinstance(offset, int) and 0 <= offset <= size and size - offset <= SCAN_MAX:
        data = tail.bytes_after(offset)
        lines, used = complete_lines(data)
        for line in lines:
            att = listing_record(line)
            if att is not None:
                listing = apply(listing, att)
        offset += used
    else:
        # A first look, or more written since the last one than a run reads: the newest full listing in the last
        # SCAN_MAX bytes, with what came after it. With none there, what was known stays.
        start = max(0, size - SCAN_MAX)
        # One byte before the start says whether the first line read is whole.
        data = tail.bytes_after(max(0, start - 1))
        whole = start == 0 or data[:1] == b"\n"
        if start > 0:
            data = data[1:]
        lines, used = complete_lines(data)
        if not whole and lines:
            lines = lines[1:]
        found = [att for att in (listing_record(line) for line in lines) if att is not None]
        first = max((i for i, att in enumerate(found) if att.get("isInitial")), default=None)
        if first is not None:
            listing = None
            found = found[first:]
        for att in found:
            listing = apply(listing, att)
        offset = start + used
    state = {"transcript": transcript, "offset": offset,
             "listing": [[n, d] for n, d in listing.items()] if listing is not None else None}
    return listing, state


# ---- where each skill is ----

def settings_files(cwd):
    files = [os.path.join(config_dir(), "settings.json")]
    if cwd:
        files += [os.path.join(cwd, ".claude", "settings.json"), os.path.join(cwd, ".claude", "settings.local.json")]
    return files


def merged_setting(cwd, key):
    """The setting `key` from the user, project and local settings, later ones on top, for an object setting."""
    out = {}
    for f in settings_files(cwd):
        out.update(as_dict(as_dict(load_json(f)).get(key)))
    return out


def project_skill_dirs(cwd):
    """The .claude/skills folders from `cwd` up to its git root, short of the home folder, nearest first."""
    if not cwd or not os.path.isabs(cwd):
        return []
    home = os.path.normcase(os.path.abspath(os.path.expanduser("~")))
    d = os.path.abspath(cwd)
    root, probe = None, d
    while True:
        if os.path.exists(os.path.join(probe, ".git")):
            root = probe
            break
        up = os.path.dirname(probe)
        if up == probe:
            break
        probe = up
    out = []
    while True:
        if os.path.normcase(d) == home:
            break
        out.append(os.path.join(d, ".claude", "skills"))
        if root is not None and d == root:
            break
        up = os.path.dirname(d)
        if up == d:
            break
        d = up
    return out


def plugin_roots(cwd):
    """{plugin name: [root, ...]}, the enabled ones first. A plugin from a directory marketplace is loaded where it lies
    in that marketplace; any other from the copy Claude Code installed."""
    plugins = config_dir()
    installed = as_dict(as_dict(load_json(os.path.join(plugins, "plugins", "installed_plugins.json"))).get("plugins"))
    markets = as_dict(load_json(os.path.join(plugins, "plugins", "known_marketplaces.json")))
    enabled = merged_setting(cwd, "enabledPlugins")
    found = {}
    for key, entries in installed.items():
        name, _, market = str(key).partition("@")
        root = None
        m = as_dict(markets.get(market))
        place = m.get("installLocation")
        if as_dict(m.get("source")).get("source") == "directory" and isinstance(place, str):
            manifest = as_dict(load_json(os.path.join(place, ".claude-plugin", "marketplace.json")))
            for p in manifest.get("plugins") or []:
                if isinstance(p, dict) and p.get("name") == name and isinstance(p.get("source"), str):
                    root = os.path.normpath(os.path.join(place, p["source"]))
        if root is None:
            for e in entries if isinstance(entries, list) else [entries]:
                if isinstance(e, dict) and isinstance(e.get("installPath"), str):
                    root = e["installPath"]
                    break
        if root:
            found.setdefault(name, []).append((enabled.get(key) is not True, root))
    out = {name: [r for _, r in sorted(roots, key=lambda x: x[0])] for name, roots in found.items()}
    own = os.environ.get("CLAUDE_PLUGIN_ROOT")
    if own and os.path.isdir(own):
        name = as_dict(load_json(os.path.join(own, ".claude-plugin", "plugin.json"))).get("name") or os.path.basename(own)
        out[name] = [own] + [r for r in out.get(name, []) if r != own]
    return out


def plugin_skill_dirs(root):
    given = as_dict(load_json(os.path.join(root, ".claude-plugin", "plugin.json"))).get("skills")
    if isinstance(given, str):
        given = [given]
    if isinstance(given, list) and given:
        return [os.path.normpath(os.path.join(root, g)) for g in given if isinstance(g, str)]
    return [os.path.join(root, "skills")]


def locate(name, cwd, roots):
    """(SKILL.md path, the skill's own name, the name the model invokes it by) or None when no SKILL.md is found."""
    if ":" in name:
        plugin, _, rest = name.partition(":")
        parts = rest.split(":")
        for root in roots.get(plugin, []):
            for d in plugin_skill_dirs(root):
                path = os.path.join(d, *parts, "SKILL.md")
                if os.path.isfile(path):
                    return path, parts[-1], name
                if len(parts) == 1 and os.path.basename(d) == parts[0] and os.path.isfile(os.path.join(d, "SKILL.md")):
                    return os.path.join(d, "SKILL.md"), parts[0], name
        return None
    managed = os.path.join(MANAGED.get(sys.platform, MANAGED_DEFAULT), ".claude", "skills")
    for d in [managed, os.path.join(config_dir(), "skills")] + project_skill_dirs(cwd):
        path = os.path.join(d, name, "SKILL.md")
        if os.path.isfile(path):
            return path, name, name
    return None


def text_of(path):
    try:
        with open(path, encoding="utf-8") as fh:
            return fh.read()
    except Exception:
        return ""


# ---- the file ----

def build(listing, cwd):
    """The .skills content for `listing`, without its time."""
    roots = plugin_roots(cwd)
    overrides = merged_setting(cwd, "skillOverrides")
    skills, without, cut = [], 0, 0
    for name, desc in listing.items():
        where = locate(name, cwd, roots)
        if where:
            path, own, invoke = where
            item = {"name": own, "path": os.path.abspath(path)}
            if invoke != own:
                item["invoke"] = invoke
            skills.append(item)
        if desc is None:
            if overrides.get(name) != NAME_ONLY:
                without += 1
        elif desc.endswith(ELLIPSIS) and not (where and desc in text_of(where[0])):
            cut += 1
    total = len(listing)
    if not without and not cut:
        why = "Claude Code listed all %d skills with their full descriptions" % total
    else:
        said = []
        if without:
            said.append("%d of %d skills with only their name" % (without, total))
        if cut:
            said.append("%d %s shortened" % (cut, "description" if cut == 1 else "descriptions"))
        why = "Claude Code listed " + " and ".join(said)
    skills.sort(key=lambda s: (s.get("invoke") or s["name"]))
    return {"format": FORMAT, "agent": AGENT, "fits": not without and not cut, "why": why, "skills": skills}


def now_iso():
    return datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def respond(payload, directory=None):
    plan = plan_file(payload, directory)
    transcript = payload.get("transcript_path")
    if not plan or not isinstance(transcript, str) or not os.path.isfile(transcript):
        return
    if not settings(os.path.dirname(plan)).get("enabled", True):
        return
    seen_path = side_file(plan, SKILLS_SEEN_SUFFIX)
    seen = load_json(seen_path)
    listing, state = scan(transcript, seen if isinstance(seen, dict) else {})
    if state != seen:
        write_quietly(seen_path, json.dumps(state, ensure_ascii=False))
    if listing is None:
        return
    cwd = payload.get("cwd") if isinstance(payload.get("cwd"), str) else ""
    body = build(listing, cwd)
    out = side_file(plan, SKILLS_SUFFIX)
    old = as_dict(load_json(out))
    if {k: v for k, v in old.items() if k != "writtenAt"} == body:
        return
    text = {"format": body["format"], "agent": body["agent"], "writtenAt": now_iso()}
    text.update({k: body[k] for k in ("fits", "why", "skills")})
    write_quietly(out, json.dumps(text, ensure_ascii=False, indent=1) + "\n")


def main():
    try:
        payload = read_payload()
    except Exception:
        return 0
    if isinstance(payload, dict):
        try:
            respond(payload)
        except Exception:
            pass
    return 0


def selftest():
    import shutil
    import tempfile
    import time

    from plan_path import EXAMPLE_SESSION_ID

    failures = []

    def check(label, cond):
        print(("PASS " if cond else "FAIL ") + label)
        if not cond:
            failures.append(label)

    def put(path, text):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", encoding="utf-8") as fh:
            fh.write(text)

    def skill(folder, desc):
        put(os.path.join(folder, "SKILL.md"), "---\nname: %s\ndescription: %s\n---\n\nBody.\n" % (os.path.basename(folder), desc))

    def listing(entries, initial=True):
        lines = ["- %s: %s" % (n, d) if d is not None else "- %s" % n for n, d in entries]
        return json.dumps({"type": "attachment", "isSidechain": False, "attachment": {
            "type": "skill_listing", "content": "\n".join(lines), "skillCount": len(entries), "isInitial": initial,
            "names": [n for n, _ in entries]}}) + "\n"

    keys = ("HOME", "USERPROFILE", "CLAUDE_CONFIG_DIR", "CLAUDE_PLUGIN_ROOT")
    saved = {k: os.environ.get(k) for k in keys}
    tmp = tempfile.mkdtemp()
    try:
        home = os.path.join(tmp, "home")
        cfg = os.path.join(home, ".claude")
        data = os.path.join(tmp, "data")
        os.makedirs(data)
        os.environ["HOME"] = os.environ["USERPROFILE"] = home
        os.environ["CLAUDE_CONFIG_DIR"] = cfg
        os.environ.pop("CLAUDE_PLUGIN_ROOT", None)

        skill(os.path.join(cfg, "skills", "blind-review"), "Read a text the way a stranger would")
        skill(os.path.join(cfg, "skills", "on-purpose"), "Ends on purpose…")
        proj = os.path.join(home, "work", "app")
        os.makedirs(os.path.join(proj, ".git"))
        cwd = os.path.join(proj, "src")
        os.makedirs(cwd)
        skill(os.path.join(proj, ".claude", "skills", "build-it"), "Builds the app and runs its tests")
        skill(os.path.join(home, "work", ".claude", "skills", "outside"), "Above the git root")
        place = os.path.join(tmp, "market")
        put(os.path.join(place, ".claude-plugin", "marketplace.json"),
            json.dumps({"plugins": [{"name": "tools", "source": "./tools"}]}))
        skill(os.path.join(place, "tools", "skills", "deploy"), "Deploy the service")
        skill(os.path.join(place, "tools", "skills", "db", "migrate"), "Run the migrations")
        cache = os.path.join(tmp, "cache")
        skill(os.path.join(cache, "tools", "1.0", "skills", "deploy"), "An older copy")
        put(os.path.join(cache, "docs", "2.0", ".claude-plugin", "plugin.json"), json.dumps({"name": "docs", "skills": ["./extra"]}))
        skill(os.path.join(cache, "docs", "2.0", "extra", "write"), "Write the docs")
        put(os.path.join(cfg, "plugins", "installed_plugins.json"), json.dumps({"version": 2, "plugins": {
            "tools@local": [{"scope": "user", "installPath": os.path.join(cache, "tools", "1.0")}],
            "docs@gh": [{"scope": "user", "installPath": os.path.join(cache, "docs", "2.0")}]}}))
        put(os.path.join(cfg, "plugins", "known_marketplaces.json"), json.dumps({
            "local": {"source": {"source": "directory", "path": place}, "installLocation": place},
            "gh": {"source": {"source": "github", "repo": "someone/docs"}, "installLocation": os.path.join(tmp, "gh")}}))
        put(os.path.join(cfg, "settings.json"), json.dumps({"enabledPlugins": {"tools@local": True, "docs@gh": True}}))

        sid = EXAMPLE_SESSION_ID
        transcript = os.path.join(tmp, "t.jsonl")
        put(transcript, json.dumps({"type": "user", "message": {"content": "hello"}}) + "\n")
        out = os.path.join(data, sid + SKILLS_SUFFIX)

        def run(session=sid, folder=cwd, path=transcript):
            respond({"session_id": session, "transcript_path": path, "cwd": folder, "hook_event_name": "Stop"}, data)

        def written(session=sid):
            return load_json(os.path.join(data, session + SKILLS_SUFFIX))

        def append(text, path=transcript):
            with open(path, "a", encoding="utf-8") as fh:
                fh.write(text)

        run()
        check("no file while the transcript holds no listing", not os.path.exists(out))

        full = [("blind-review", "Read a text the way a stranger would"), ("build-it", "Builds the app and runs its tests"),
                ("tools:deploy", "Deploy the service"), ("tools:db:migrate", "Run the migrations"),
                ("docs:write", "Write the docs"), ("simplify", "Bundled with Claude Code"),
                ("frontend:test", "A command in .claude/commands"), ("outside", "Above the git root")]
        append(listing(full))
        run()
        w = written()
        by = {s.get("invoke", s["name"]): s for s in (w or {}).get("skills", [])}
        check("a whole listing fits", bool(w) and w.get("fits") is True and w.get("format") == 1
              and w.get("agent") == "claude-code" and isinstance(w.get("writtenAt"), str))
        check("the why says every skill had its full description",
              bool(w) and w.get("why") == "Claude Code listed all 8 skills with their full descriptions")
        check("a user skill is found in the config folder, with no invoke name of its own",
              by.get("blind-review") == {"name": "blind-review", "path": os.path.join(cfg, "skills", "blind-review", "SKILL.md")})
        check("a project skill is found in a .claude/skills above the working folder",
              by.get("build-it", {}).get("path") == os.path.join(proj, ".claude", "skills", "build-it", "SKILL.md"))
        check("a plugin from a directory marketplace is read where it lies, not from the installed copy",
              by.get("tools:deploy") == {"name": "deploy", "invoke": "tools:deploy",
                                         "path": os.path.join(place, "tools", "skills", "deploy", "SKILL.md")})
        check("a nested plugin skill takes the folders between as parts of its name",
              by.get("tools:db:migrate", {}).get("path") == os.path.join(place, "tools", "skills", "db", "migrate", "SKILL.md"))
        check("a plugin from another marketplace is read from its installed copy, in the folders its manifest names",
              by.get("docs:write", {}).get("path") == os.path.join(cache, "docs", "2.0", "extra", "write", "SKILL.md"))
        check("a bundled skill, a command and a skill above the git root are left out, having no SKILL.md found",
              not {"simplify", "frontend:test", "outside"} & set(by))

        append(listing([("on-purpose", "Ends on purpose…")], initial=False))
        run()
        w = written()
        check("a listing of changed skills adds to the last whole one, and a description that ends in an ellipsis of "
              "its own is not taken for a shortened one", bool(w) and w.get("fits") is True and len(w.get("skills", [])) == 6)

        past = time.time() - 1000
        os.utime(out, (past, past))
        run()
        check("an unchanged list is not written again", abs(os.path.getmtime(out) - past) < 1)

        append(listing([("blind-review", None), ("build-it", "Builds the app and…"), ("tools:deploy", "Deploy the service")]))
        run()
        w = written()
        check("a skill with only its name and a shortened description make it not fit",
              bool(w) and w.get("fits") is False
              and w.get("why") == "Claude Code listed 1 of 3 skills with only their name and 1 description shortened"
              and len(w.get("skills", [])) == 3)

        put(os.path.join(cwd, ".claude", "settings.local.json"), json.dumps({"skillOverrides": {"blind-review": "name-only"}}))
        run()
        w = written()
        check("a skill the user set to name-only does not count as cut",
              bool(w) and w.get("fits") is False and w.get("why") == "Claude Code listed 1 description shortened")
        os.remove(os.path.join(cwd, ".claude", "settings.local.json"))

        other = EXAMPLE_SESSION_ID[:-1] + "1"
        lone = os.path.join(tmp, "lone.jsonl")
        put(lone, listing([("blind-review", "Read a text the way a stranger would")], initial=False))
        run(other, path=lone)
        check("changed skills with no whole listing to add them to give no file", written(other) is None)

        big = os.path.join(tmp, "big.jsonl")
        put(big, listing(full))
        filler = json.dumps({"type": "assistant", "message": {"content": [{"type": "text", "text": "x" * 4000}]}}) + "\n"
        with open(big, "a", encoding="utf-8") as fh:
            fh.write(filler * (SCAN_MAX // len(filler) + 10))
        third = EXAMPLE_SESSION_ID[:-1] + "2"
        run(third, path=big)
        check("a listing further back than one run reads gives no file", written(third) is None)
        append(listing([("blind-review", "Read a text the way a stranger would")]), path=big)
        run(third, path=big)
        w = written(third)
        check("the next whole listing is found once it is written",
              bool(w) and w.get("fits") is True and [s["name"] for s in w["skills"]] == ["blind-review"])

        fourth = EXAMPLE_SESSION_ID[:-1] + "3"
        put(os.path.join(data, "config.json"), json.dumps({"enabled": False}))
        run(fourth)
        check("nothing is written while the work plan is switched off", written(fourth) is None
              and not os.path.exists(os.path.join(data, fourth + SKILLS_SEEN_SUFFIX)))
    finally:
        for k, v in saved.items():
            if v is None:
                os.environ.pop(k, None)
            else:
                os.environ[k] = v
        shutil.rmtree(tmp, ignore_errors=True)
    if failures:
        print("%d checks failed" % len(failures))
        return 1
    print("all checks pass")
    return 0


if __name__ == "__main__":
    if sys.argv[1:2] == ["--selftest"]:
        sys.exit(selftest())
    sys.exit(main())
