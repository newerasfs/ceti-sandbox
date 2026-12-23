"""Stage the offline game without an SDK or signing key. Run with a fresh output directory."""
import argparse
import json
from pathlib import Path
import shutil


def exclusions(source):
    # The renderer uses the shared atlas, the three ground textures and
    # either generated geometry or the individual GLBs. Individual sprite
    # previews are used by the authoring tools, never by the WebView.
    catalog = Path("data/planet_biospheres.json")
    worlds = json.loads((source / catalog).read_text())
    skip = {catalog}
    assert len(worlds) == 34
    for key, world in worlds.items():
        folder = Path("assets/planets") / key
        manifest = source / folder / "manifest.json"
        assert world == json.loads(manifest.read_text()) and world["id"] == key
        assert len(world["assets"]) == 90
        for name in ("atlas", "albedo", "normal", "roughness"):
            assert (source / world[name]).is_file()
        for asset in world["assets"]:
            model, sprite = Path(asset["model"]), Path(asset["sprite"])
            assert sprite == model.with_suffix(".png") and model.suffix == ".glb"
            assert sprite.parent.parent == folder and sprite not in skip
            assert (source / model).is_file() and (source / sprite).is_file()
            skip.add(sprite)
    assert len(skip) == 3061
    return skip


def stage(source, game, full):
    source, game = source.resolve(), game.resolve()
    if source == game or game in source.parents or source in game.parents:
        raise ValueError("Staging directory must be separate from the game")
    skip = set() if full else exclusions(source)
    for name in ("assets", "css", "data", "js", "lib"):
        dst = game / name
        if dst.exists():
            shutil.rmtree(dst)
        def ignored(folder, names):
            rel = Path(folder).relative_to(source)
            return [n for n in names if rel / n in skip]
        shutil.copytree(source / name, dst, ignore=ignored)
    for name in ("index.html", "interface.html", "maps.html", "manifest.json", "MAPS.md"):
        shutil.copy2(source / name, game / name)
    start = game / "js/start.js"
    text = start.read_text()
    needle = "if('serviceWorker' in navigator&&isSecureContext)"
    assert text.count(needle) == 1
    start.write_text(text.replace(needle, "if(!window.CetiAndroid&&'serviceWorker' in navigator&&isSecureContext)"))
    photo = (game / "js/photo.js").read_text()
    java = (Path(__file__).parent / "src/ru/cetisandbox/game/GameActivity.java").read_text()
    for method in ("beginPng", "appendPng", "finishPng", "cancelPng"):
        assert method + "(" in photo and " " + method + "(" in java
    assert (game / "assets/CREDITS.txt").is_file()
    files = [p for p in game.rglob("*") if p.is_file()]
    print(json.dumps({"files": len(files), "bytes": sum(p.stat().st_size for p in files),
                      "excluded": len(skip), "excludedBytes": sum((source / p).stat().st_size for p in skip)}))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("game", type=Path)
    parser.add_argument("--full", action="store_true", help="Include the original authoring assets")
    args = parser.parse_args()
    stage(args.source, args.game, args.full)
