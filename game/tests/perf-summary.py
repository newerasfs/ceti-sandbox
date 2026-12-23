"""Summarize probe.cjs JSON lines or a physics-perf.cjs / brush-sweep.cjs result."""
import json
import math
import statistics
import sys
from collections import defaultdict


def describe(values):
    s = sorted(values)
    return dict(n=len(s), p50=statistics.median(s), p95=s[math.ceil(.95*len(s))-1],
                p99=s[math.ceil(.99*len(s))-1], worst=s[-1])


def summarize(path):
    runs = [json.loads(line) for line in open(path, encoding="utf-8") if line.strip()]
    series, clocks = defaultdict(list), defaultdict(list)

    def simulation(run, budget):
        name = "solar" + str(run["n"])
        samples = run["samples"]
        series[name].append([s[0] for s in samples])
        clocks[name].append(dict(years=sum(s[1] for s in samples),
                                 steps=sum(s[2] for s in samples),
                                 over=sum(s[0] > budget for s in samples)))

    for run in runs:
        if isinstance(run, list):
            for entry in run:
                if "prune" in entry:
                    series[f"brush{entry['n']}-{entry['prune']}"].append(entry["samples"])
                else:
                    simulation(entry, 6)
            continue
        for stage in run["stages"]:
            simulation(stage, stage["budget"])
        series["regeneration"].append([s["rebuild"] for s in run["stages"]])
        for stage in run["isolated"]:
            for key in ("limit", "hosts", "coll"):
                if key in stage:
                    series[key+str(stage["n"])].append(stage[key])
        for key in ("cpu", "interval", "gpu", "calls", "triangles", "blocking", "upload",
                    "geometries", "textures", "renderbufferStorage", "compileShader"):
            vals = [s[key] for s in run["graphics"]["samples"] if key in s]
            if vals:
                series[key].append(vals)
        series["startup"].append([run["env"]["startup"]])
        series["reload"].append([run["reload"]])
        series["longTasks"].append([len(run["longTasks"])])
    out = {}
    for key, groups in series.items():
        out[key] = describe([t for g in groups for t in g])
        out[key]["p95ByRun"] = [describe(g)["p95"] for g in groups]
        if key in clocks:
            out[key]["clock"] = clocks[key]
    return out


if __name__ == "__main__":
    print(json.dumps({file: summarize(file) for file in sys.argv[1:]}, indent=2))
