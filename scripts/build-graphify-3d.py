#!/usr/bin/env python3
"""Build graphify-out/graph-3d.html from graphify-out/graph.json.

Also patches community colors/labels in graph.html so the 2D legend uses
distinct hues and readable hub names (stock graphify only has 10 palette colors).

Usage:
  python3 scripts/build-graphify-3d.py
"""
from __future__ import annotations

import json
import math
import re
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "graphify-out"
GRAPH_JSON = OUT / "graph.json"
OUT_3D = OUT / "graph-3d.html"
OUT_2D = OUT / "graph.html"

# Names too short/generic to stand alone in a color legend
GENERIC = {
    "t", "speak", "sendjson", "savegame", "loadgame",
    "main", "app", "index", "utils", "data", "helpers",
}


def hsl_color(cid: int, n: int = 172) -> str:
    """Spread communities around the hue wheel; keep saturation/lightness readable on dark bg."""
    # Golden-angle spacing avoids adjacent communities sharing similar hues
    hue = (cid * 137.508) % 360
    sat = 62 + (cid % 3) * 8
    light = 52 + (cid % 5) * 4
    return f"hsl({hue:.1f} {sat}% {light}%)"


def enrich_community_names(nodes: list[dict]) -> dict[int, str]:
    """Map community id → readable label (hub name, with file context when needed)."""
    by_cid: dict[int, list[dict]] = defaultdict(list)
    for n in nodes:
        cid = n.get("community")
        if cid is None:
            continue
        by_cid[int(cid)].append(n)

    labels: dict[int, str] = {}
    for cid, members in by_cid.items():
        # Prefer existing community_name; fall back to majority label
        raw = (members[0].get("community_name") or "").strip()
        if not raw or raw.startswith("Community "):
            # pick most common non-empty label among highest-"degree" proxies: prefer file hubs
            counts = Counter((m.get("label") or "").strip() for m in members if m.get("label"))
            raw = counts.most_common(1)[0][0] if counts else f"Community {cid}"

        # Dominant source file among members
        files = Counter(
            Path(str(m.get("source_file") or "")).name
            for m in members
            if m.get("source_file")
        )
        top_file = files.most_common(1)[0][0] if files else ""

        stem = raw[:-2] if raw.endswith("()") else raw
        key = stem.strip().lower()
        file_stem = Path(top_file).stem.lower() if top_file else ""

        if raw.startswith("Community ") and top_file:
            labels[cid] = top_file
        elif top_file and (len(stem) <= 3 or key in GENERIC):
            # Bare identifiers like "t" / "speak" need the file for the legend
            if key != file_stem and stem != top_file:
                labels[cid] = f"{stem} · {top_file}"
            else:
                labels[cid] = top_file
        else:
            labels[cid] = stem if stem else (top_file or f"Community {cid}")
    return labels


def build_payload(graph: dict, labels: dict[int, str]) -> dict:
    nodes_out = []
    degrees = Counter()
    for link in graph.get("links") or []:
        degrees[link.get("source")] += 1
        degrees[link.get("target")] += 1

    for n in graph["nodes"]:
        cid = int(n.get("community") or 0)
        nid = n["id"]
        deg = degrees.get(nid, 1)
        nodes_out.append({
            "id": nid,
            "name": n.get("label") or nid,
            "community": cid,
            "community_name": labels.get(cid, n.get("community_name") or f"Community {cid}"),
            "source_file": n.get("source_file") or "",
            "source_location": n.get("source_location") or "",
            "file_type": n.get("file_type") or "code",
            "val": max(1.5, min(14, 1.2 + math.sqrt(deg) * 1.1)),
            "color": hsl_color(cid),
        })

    links_out = []
    for link in graph.get("links") or []:
        links_out.append({
            "source": link["source"],
            "target": link["target"],
            "relation": link.get("relation") or "",
            "confidence": link.get("confidence") or "",
        })

    # Legend: largest communities first
    counts = Counter(n["community"] for n in nodes_out)
    legend = [
        {
            "cid": cid,
            "label": labels[cid],
            "count": counts[cid],
            "color": hsl_color(cid),
        }
        for cid in sorted(counts.keys(), key=lambda c: (-counts[c], labels.get(c, "")))
    ]
    return {"nodes": nodes_out, "links": links_out, "legend": legend}


def render_3d_html(payload: dict) -> str:
    data_json = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    # Escape </script> in embedded JSON
    data_json = data_json.replace("</", "<\\/")

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Hanzi Samurai — knowledge graph (3D)</title>
<style>
  * {{ box-sizing: border-box; margin: 0; padding: 0; }}
  body {{
    background: #0b0d14;
    color: #e8eaef;
    font-family: "IBM Plex Sans", "Segoe UI", system-ui, sans-serif;
    display: flex;
    height: 100vh;
    overflow: hidden;
  }}
  #graph {{
    flex: 1 1 auto;
    position: relative;
    min-width: 0;
    height: 100vh;
    overflow: hidden;
  }}
  #graph canvas {{ display: block; }}
  #hint {{
    position: absolute; left: 14px; bottom: 14px; z-index: 2;
    font-size: 12px; color: #8b93a7; background: rgba(11,13,20,.72);
    padding: 8px 10px; border-radius: 8px; border: 1px solid #24304a;
    pointer-events: none; line-height: 1.45;
  }}
  #sidebar {{
    flex: 0 0 320px;
    width: 320px;
    max-width: 40vw;
    background: #121826;
    border-left: 1px solid #24304a;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    z-index: 3;
    position: relative;
  }}
  #search-wrap {{ padding: 12px; border-bottom: 1px solid #24304a; }}
  #search {{
    width: 100%; background: #0b0d14; border: 1px solid #33415f; color: #e8eaef;
    padding: 8px 10px; border-radius: 8px; font-size: 13px; outline: none;
  }}
  #search:focus {{ border-color: #6ea8fe; }}
  #search-results {{
    max-height: 140px; overflow-y: auto; padding: 4px 12px;
    border-bottom: 1px solid #24304a; display: none;
  }}
  .search-item {{
    padding: 5px 6px; cursor: pointer; border-radius: 5px; font-size: 12px;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }}
  .search-item:hover {{ background: #1c2740; }}
  #info {{
    padding: 14px; border-bottom: 1px solid #24304a; min-height: 150px;
    font-size: 13px; line-height: 1.55; color: #c5cad6;
  }}
  #info h3 {{
    font-size: 11px; letter-spacing: .06em; text-transform: uppercase;
    color: #8b93a7; margin-bottom: 8px;
  }}
  #info .title {{ color: #fff; font-weight: 600; font-size: 14px; margin-bottom: 6px; }}
  #info .field {{ margin-bottom: 4px; }}
  #info .empty {{ color: #5c657a; font-style: italic; }}
  #legend-wrap {{ flex: 1; overflow-y: auto; padding: 12px; }}
  #legend-wrap h3 {{
    font-size: 11px; letter-spacing: .06em; text-transform: uppercase;
    color: #8b93a7; margin-bottom: 8px;
  }}
  #legend-controls {{
    display: flex; gap: 10px; align-items: center; margin-bottom: 10px;
    font-size: 12px; color: #8b93a7;
  }}
  #legend-controls button {{
    background: #1c2740; border: 1px solid #33415f; color: #c5cad6;
    border-radius: 6px; padding: 4px 8px; cursor: pointer; font-size: 12px;
  }}
  #legend-controls button:hover {{ border-color: #6ea8fe; color: #fff; }}
  .legend-item {{
    display: flex; align-items: center; gap: 8px; padding: 5px 4px;
    cursor: pointer; border-radius: 6px; font-size: 12px;
    width: 100%; background: transparent; border: 0; color: inherit; text-align: left;
  }}
  .legend-item:hover {{ background: #1c2740; }}
  .legend-item.off {{ opacity: .32; }}
  .legend-dot {{ width: 12px; height: 12px; border-radius: 50%; flex-shrink: 0; }}
  .legend-label {{ flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }}
  .legend-count {{ color: #6b7388; font-size: 11px; }}
  #stats {{
    padding: 10px 14px; border-top: 1px solid #24304a;
    font-size: 11px; color: #5c657a;
  }}
</style>
</head>
<body>
  <div id="graph">
    <div id="hint">
      Drag to rotate · Scroll to zoom · Right-drag to pan<br/>
      Click a node for details · Toggle communities in the legend
    </div>
  </div>
  <aside id="sidebar">
    <div id="search-wrap">
      <input id="search" type="search" placeholder="Search nodes…" autocomplete="off" />
    </div>
    <div id="search-results"></div>
    <div id="info">
      <h3>Selection</h3>
      <div class="empty">Click a node</div>
    </div>
    <div id="legend-wrap">
      <h3>Communities (color key)</h3>
      <div id="legend-controls">
        <button type="button" id="all-on">All on</button>
        <button type="button" id="all-off">All off</button>
      </div>
      <div id="legend"></div>
    </div>
    <div id="stats"></div>
  </aside>

  <script src="https://unpkg.com/three@0.160.0/build/three.min.js"></script>
  <script src="https://unpkg.com/3d-force-graph@1.73.3/dist/3d-force-graph.min.js"></script>
  <script>
const DATA = {data_json};

const enabled = new Set(DATA.legend.map(c => c.cid));
const nodeById = Object.fromEntries(DATA.nodes.map(n => [n.id, n]));

// Place each community around a sphere so color groups separate in 3D
const communityCenters = {{}};
DATA.legend.forEach((c, i) => {{
  const n = DATA.legend.length;
  const phi = Math.acos(1 - 2 * (i + 0.5) / n);
  const theta = Math.PI * (1 + Math.sqrt(5)) * i;
  const r = 280;
  communityCenters[c.cid] = {{
    x: r * Math.sin(phi) * Math.cos(theta),
    y: r * Math.sin(phi) * Math.sin(theta),
    z: r * Math.cos(phi),
  }};
}});

function esc(s) {{
  return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}}

function visibleGraph() {{
  const prev = Object.fromEntries(
    (Graph?.graphData?.().nodes || []).map(n => [n.id, n])
  );
  const nodes = DATA.nodes.filter(n => enabled.has(n.community)).map(n => {{
    const existing = prev[n.id];
    if (existing && Number.isFinite(existing.x)) {{
      return {{ ...n, x: existing.x, y: existing.y, z: existing.z, vx: existing.vx, vy: existing.vy, vz: existing.vz }};
    }}
    const c = communityCenters[n.community] || {{ x: 0, y: 0, z: 0 }};
    return {{
      ...n,
      x: c.x + (Math.random() - 0.5) * 40,
      y: c.y + (Math.random() - 0.5) * 40,
      z: c.z + (Math.random() - 0.5) * 40,
    }};
  }});
  const ids = new Set(nodes.map(n => n.id));
  const links = DATA.links.filter(l => {{
    const s = typeof l.source === 'object' ? l.source.id : l.source;
    const t = typeof l.target === 'object' ? l.target.id : l.target;
    return ids.has(s) && ids.has(t);
  }});
  return {{ nodes, links }};
}}

function clusterForce(alpha) {{
  return function() {{
    for (const node of Graph.graphData().nodes) {{
      const c = communityCenters[node.community];
      if (!c) continue;
      node.vx += (c.x - node.x) * alpha * 0.08;
      node.vy += (c.y - node.y) * alpha * 0.08;
      node.vz += (c.z - node.z) * alpha * 0.08;
    }}
  }};
}}

const graphEl = document.getElementById('graph');
const Graph = ForceGraph3D()(graphEl)
  .width(graphEl.clientWidth)
  .height(graphEl.clientHeight)
  .backgroundColor('#0b0d14')
  .nodeId('id')
  .nodeLabel(n => `${{n.name}}\\n${{n.community_name}}\\n${{n.source_file}}`)
  .nodeRelSize(5)
  .nodeVal('val')
  .nodeOpacity(0.95)
  .nodeColor(n => enabled.has(n.community) ? n.color : 'rgba(80,80,90,0.15)')
  .linkColor(() => 'rgba(160,180,220,0.28)')
  .linkOpacity(0.45)
  .linkWidth(0.5)
  .showNavInfo(false)
  .cooldownTicks(180)
  .onNodeClick(n => {{
    showInfo(n);
    const dist = 110;
    Graph.cameraPosition(
      {{ x: n.x + dist, y: n.y + dist * 0.45, z: n.z + dist }},
      n,
      900
    );
  }});

window.addEventListener('resize', () => {{
  Graph.width(graphEl.clientWidth).height(graphEl.clientHeight);
}});

// Stronger charge + community clustering so the cloud opens in 3D
Graph.d3Force('charge').strength(-90);
Graph.d3Force('link').distance(28).strength(0.35);
Graph.d3Force('center', null);
Graph.d3Force('cluster', clusterForce(1));

function refresh(resetCamera = false) {{
  const vis = visibleGraph();
  Graph.graphData(vis);
  if (resetCamera) Graph.cameraPosition({{ x: 420, y: 260, z: 420 }});
  document.getElementById('stats').textContent =
    `${{vis.nodes.length}} nodes · ${{vis.links.length}} links · ${{enabled.size}}/${{DATA.legend.length}} communities`;
}}

function showInfo(n) {{
  if (!n) {{
    document.getElementById('info').innerHTML = '<h3>Selection</h3><div class="empty">Click a node</div>';
    return;
  }}
  document.getElementById('info').innerHTML = `
    <h3>Selection</h3>
    <div class="title">${{esc(n.name)}}</div>
    <div class="field"><b>Community</b>: <span style="color:${{esc(n.color)}}">${{esc(n.community_name)}}</span></div>
    <div class="field"><b>File</b>: ${{esc(n.source_file || '—')}}${{n.source_location ? ' ' + esc(n.source_location) : ''}}</div>
    <div class="field"><b>Type</b>: ${{esc(n.file_type)}}</div>
  `;
}}

function renderLegend() {{
  const root = document.getElementById('legend');
  root.innerHTML = DATA.legend.map(c => `
    <button type="button" class="legend-item ${{enabled.has(c.cid) ? '' : 'off'}}" data-cid="${{c.cid}}" title="${{esc(c.label)}}">
      <span class="legend-dot" style="background:${{esc(c.color)}}"></span>
      <span class="legend-label">${{esc(c.label)}}</span>
      <span class="legend-count">${{c.count}}</span>
    </button>
  `).join('');
  root.querySelectorAll('.legend-item').forEach(el => {{
    el.addEventListener('click', () => {{
      const cid = Number(el.dataset.cid);
      if (enabled.has(cid)) enabled.delete(cid); else enabled.add(cid);
      renderLegend();
      refresh();
    }});
  }});
}}

document.getElementById('all-on').onclick = () => {{
  DATA.legend.forEach(c => enabled.add(c.cid));
  renderLegend(); refresh();
}};
document.getElementById('all-off').onclick = () => {{
  enabled.clear();
  renderLegend(); refresh();
}};

const results = document.getElementById('search-results');
document.getElementById('search').addEventListener('input', (e) => {{
  const q = e.target.value.trim().toLowerCase();
  if (!q) {{ results.style.display = 'none'; results.innerHTML = ''; return; }}
  const hits = DATA.nodes.filter(n =>
    n.name.toLowerCase().includes(q) ||
    (n.source_file || '').toLowerCase().includes(q) ||
    (n.community_name || '').toLowerCase().includes(q)
  ).slice(0, 25);
  results.style.display = 'block';
  results.innerHTML = hits.map(n =>
    `<div class="search-item" data-id="${{esc(n.id)}}">${{esc(n.name)}} <span style="color:#6b7388">· ${{esc(n.community_name)}}</span></div>`
  ).join('') || '<div class="search-item">No matches</div>';
  results.querySelectorAll('.search-item[data-id]').forEach(el => {{
    el.addEventListener('click', () => {{
      const n = nodeById[el.dataset.id];
      if (!n) return;
      if (!enabled.has(n.community)) {{
        enabled.add(n.community);
        renderLegend();
        refresh();
      }}
      setTimeout(() => {{
        const live = Graph.graphData().nodes.find(x => x.id === n.id);
        if (!live) {{ showInfo(n); return; }}
        showInfo(live);
        const dist = 110;
        Graph.cameraPosition(
          {{ x: live.x + dist, y: live.y + dist * 0.45, z: live.z + dist }},
          live,
          900
        );
      }}, 80);
    }});
  }});
}});

renderLegend();
refresh(true);
  </script>
</body>
</html>
"""


def patch_2d_html(labels: dict[int, str], legend: list[dict]) -> None:
    """Update colors + legend labels inside stock graph.html if present."""
    if not OUT_2D.exists():
        return
    html = OUT_2D.read_text(encoding="utf-8")

    # Replace LEGEND array
    legend_json = json.dumps(
        [{"cid": c["cid"], "color": c["color"], "label": c["label"], "count": c["count"]} for c in legend],
        ensure_ascii=False,
    )
    html2, n_leg = re.subn(
        r"const LEGEND = \[.*?\];",
        f"const LEGEND = {legend_json};",
        html,
        count=1,
        flags=re.S,
    )
    if n_leg != 1:
        print("warn: could not patch LEGEND in graph.html")
        return

    # Patch node colors + community_name inside RAW_NODES
    m = re.search(r"const RAW_NODES = (\[.*?\]);", html2, flags=re.S)
    if not m:
        print("warn: could not find RAW_NODES in graph.html")
        OUT_2D.write_text(html2, encoding="utf-8")
        return
    try:
        nodes = json.loads(m.group(1))
    except json.JSONDecodeError:
        print("warn: RAW_NODES JSON parse failed")
        OUT_2D.write_text(html2, encoding="utf-8")
        return

    for n in nodes:
        cid = int(n.get("community") or n.get("_community") or 0)
        n["color"] = hsl_color(cid)
        name = labels.get(cid)
        if name:
            n["community_name"] = name
            # vis.js stores mirrored fields under _community_name at runtime from community_name
            if "_community_name" in n:
                n["_community_name"] = name

    nodes_json = json.dumps(nodes, ensure_ascii=False)
    html2 = html2[: m.start(1)] + nodes_json + html2[m.end(1) :]
    OUT_2D.write_text(html2, encoding="utf-8")
    print(f"patched {OUT_2D.relative_to(ROOT)} colors + labels")


def sync_graph_json_labels(graph: dict, labels: dict[int, str]) -> None:
    for n in graph["nodes"]:
        cid = int(n.get("community") or 0)
        if cid in labels:
            n["community_name"] = labels[cid]
    GRAPH_JSON.write_text(json.dumps(graph, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def main() -> None:
    if not GRAPH_JSON.exists():
        raise SystemExit(f"missing {GRAPH_JSON} — run: graphify extract . --code-only && graphify cluster-only .")

    graph = json.loads(GRAPH_JSON.read_text(encoding="utf-8"))
    labels = enrich_community_names(graph["nodes"])
    payload = build_payload(graph, labels)

    OUT_3D.write_text(render_3d_html(payload), encoding="utf-8")
    print(f"wrote {OUT_3D.relative_to(ROOT)} ({len(payload['nodes'])} nodes, {len(payload['legend'])} communities)")

    sync_graph_json_labels(graph, labels)
    print(f"updated community_name fields in {GRAPH_JSON.relative_to(ROOT)}")

    patch_2d_html(labels, payload["legend"])

    print("top communities:")
    for c in payload["legend"][:15]:
        print(f"  {c['count']:4d}  {c['label']}")


if __name__ == "__main__":
    main()
