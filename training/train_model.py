#!/usr/bin/env python3
"""Sanitize an official price export, evaluate chronologically, and compile local ML."""
from __future__ import annotations

import argparse
import csv
import json
import math
import re
import sys
from collections import Counter
from datetime import datetime, timezone, timedelta
from pathlib import Path

HERE = Path(__file__).resolve().parent
DEFAULT_OUTPUT = HERE.parent / "extension" / "data"


def parse_args():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv", type=Path, help="Exportação de Tabela de preços em UTF-8")
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT,
                        help="Pasta para sales.json e model.json")
    parser.add_argument("--libs", type=Path,
                        help="Pasta opcional com numpy/scikit-learn no PYTHONPATH")
    return parser.parse_args()


def decimal_br(value: str) -> float:
    value = value.strip()
    return float(value.replace(".", "").replace(",", ".") if "," in value else value)


def clean_rows(path: Path):
    records = []
    with path.open(encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle, delimiter=";")
        required = {"Data", "Tipo", "Item", "Moeda", "Valor unitário", "Nível",
                    "Shiny", "Nota", "IV total", "Potência", "Qualidade"}
        missing = required.difference(reader.fieldnames or [])
        if missing:
            raise ValueError("Colunas ausentes: " + ", ".join(sorted(missing)))
        for line, row in enumerate(reader, 2):
            if row["Tipo"].strip().casefold() != "pokemon" or row["Moeda"].strip().casefold() not in ("coins", "ouro"):
                continue
            name = re.sub(r"\s+Nv\s+\d+\s*$", "", row["Item"].strip(), flags=re.I)
            if not name:
                continue
            try:
                # The current PokeIdle export and market timestamps use fixed BRT (UTC−03:00).
                at = int(datetime.strptime(row["Data"].strip(), "%Y-%m-%d %H:%M")
                          .replace(tzinfo=timezone(timedelta(hours=-3))).timestamp() * 1000)
                level = int(row["Nível"])
                iv = int(row["IV total"])
                power = int(row["Potência"])
                note = decimal_br(row["Nota"])
                quality = decimal_br(row["Qualidade"])
                price = int(row["Valor unitário"])
            except (ValueError, TypeError) as error:
                raise ValueError(f"Linha {line}: dado numérico inválido: {error}") from error
            shiny = row["Shiny"].strip().casefold() in {"sim", "yes", "true", "1", "shiny"}
            if min(level, iv, power, price) <= 0 or not math.isfinite(note + quality):
                continue
            records.append({
                "at": at, "species": name, "level": level, "iv": iv,
                "power": power, "note": round(note, 3), "quality": round(quality, 3),
                "price": price, "shiny": shiny,
                # Extras that this export does not distinguish remain unknown.
                "zMove": None, "aoeTm": None, "refinement": None,
                "individualIVs": None,
                # Used only in RAM to de-bias fitting and create anonymized aggregates.
                "_buyer": row["Comprador"].strip(),
            })
    return sorted(records, key=lambda row: (row["at"], row["species"], row["price"]))


def features(rows, species):
    import numpy as np

    index = {name: i for i, name in enumerate(species)}
    x = np.zeros((len(rows), len(species) + 5), dtype=np.float64)
    y = np.zeros(len(rows), dtype=np.float64)
    for i, row in enumerate(rows):
        if row["species"] in index:
            x[i, index[row["species"]]] = 1.0
        base = len(species)
        x[i, base:] = [math.log1p(row["level"]), row["note"], row["iv"],
                       row["power"], row["quality"]]
        y[i] = math.log1p(row["price"])
    return x, y


def sample_weights(rows, buyer_balanced=True):
    if not buyer_balanced:
        return None
    counts = Counter((row["species"], row.get("_buyer", "")) for row in rows)
    weights = [1.0 / counts[(row["species"], row.get("_buyer", ""))] for row in rows]
    average = sum(weights) / len(weights)
    return [weight / average for weight in weights]


def public_rows(rows):
    """Serialize only market attributes; discard temporary buyer keys."""
    allowed = ("at", "species", "level", "iv", "power", "note", "quality", "price",
               "shiny", "zMove", "aoeTm", "refinement", "individualIVs")
    return [{key: row[key] for key in allowed if key in row} for row in rows]


def fit(rows, species, quantile, buyer_balanced=True):
    from sklearn.ensemble import HistGradientBoostingRegressor

    x, y = features(rows, species)
    model = HistGradientBoostingRegressor(
        loss="quantile", quantile=quantile, max_iter=120, learning_rate=0.075,
        max_leaf_nodes=15, min_samples_leaf=18, l2_regularization=1,
        random_state=12, early_stopping=False,
    )
    model.fit(x, y, sample_weight=sample_weights(rows, buyer_balanced))
    return model


def compile_model(model, species, quantile):
    predictors = []
    for iteration in model._predictors:
        tree = iteration[0]
        nodes = []
        for node in tree.nodes:
            nodes.append({
                "f": int(node["feature_idx"]),
                "t": float(node["num_threshold"]),
                "l": int(node["left"]),
                "r": int(node["right"]),
                "v": float(node["value"]),
                "leaf": bool(node["is_leaf"]),
                "missingLeft": bool(node["missing_go_to_left"]),
            })
        predictors.append(nodes)
    return {
        "quantile": quantile,
        "species": species,
        "numericFeatures": ["log1p(level)", "note", "ivTotal", "power", "quality"],
        "baseline": float(model._baseline_prediction[0, 0]),
        "trees": predictors,
    }


def js_predict(compiled, row):
    features = [0.0] * (len(compiled["species"]) + 5)
    try:
        features[compiled["species"].index(row["species"])] = 1.0
    except ValueError:
        return None
    base = len(compiled["species"])
    features[base:] = [math.log1p(row["level"]), row["note"], row["iv"],
                        row["power"], row["quality"]]
    output = compiled["baseline"]
    for tree in compiled["trees"]:
        node_id = 0
        while not tree[node_id]["leaf"]:
            node = tree[node_id]
            node_id = node["l"] if features[node["f"]] <= node["t"] else node["r"]
        # sklearn HistGradientBoosting stores the shrinkage in each leaf value.
        output += tree[node_id]["v"]
    return max(0.0, math.expm1(output))


def rolling_boundaries(rows):
    # A timestamp minute is kept intact to avoid trading leakage across a split.
    groups = []
    for row in rows:
        if not groups or groups[-1][0]["at"] != row["at"]:
            groups.append([row])
        else:
            groups[-1].append(row)
    targets = [round(len(rows) * 0.6996), round(len(rows) * 0.799), round(len(rows) * 0.8998)]
    boundaries = []
    cumulative = 0
    for group in groups:
        cumulative += len(group)
        while len(boundaries) < len(targets) and cumulative >= targets[len(boundaries)]:
            boundaries.append(cumulative)
    return boundaries


def quantile(values, q):
    import numpy as np
    return float(np.quantile(values, q, method="linear"))


def comparable_prices(train_rows, target):
    same_species = [r for r in train_rows if r["species"] == target["species"] and not r["shiny"]]
    level_tolerance = max(10, target["level"] * 0.25)
    neighbors = [r for r in same_species if r["power"] == target["power"]
                 and abs(r["level"] - target["level"]) <= level_tolerance
                 and abs(r["note"] - target["note"]) <= 0.10 + 1e-9
                 and abs(r["quality"] - target["quality"]) <= 0.10 + 1e-9
                 and abs(r["iv"] - target["iv"]) <= 20]
    neighbors.sort(key=lambda r: (
        abs(r["level"] - target["level"]) / max(10, target["level"] * .25)
        + abs(r["note"] - target["note"]) / .10
        + abs(r["quality"] - target["quality"]) / .10
        + abs(r["iv"] - target["iv"]) / 20,
        -r["at"],
    ))
    return same_species, neighbors[:20]


def evaluate(rows):
    bounds = rolling_boundaries(rows)
    windows = [(0, bounds[0], bounds[1]),
               (bounds[0], bounds[1], bounds[2]),
               (bounds[1], bounds[2], len(rows))]
    reports = []
    for _, train_end, test_end in windows:
        train, test = rows[:train_end], rows[train_end:test_end]
        if not test:
            continue
        species = sorted({r["species"] for r in train})
        base_counts = Counter(r["species"] for r in train)
        model_balanced = fit(train, species, .25, True)
        model_raw = fit(train, species, .25, False)
        model50 = fit(train, species, .50, True)
        model50_raw = fit(train, species, .50, False)
        test_features, _ = features(test, species)
        comp_actual, med_actual, model25_balanced, model25_raw, model50_actual = [], [], [], [], []
        eligible = 0
        neighbor_bands = {"lt10": {"balanced": [], "raw": []},
                          "ge10": {"balanced": [], "raw": []}}
        for row_index, row in enumerate(test):
            if row["shiny"] or row["species"] not in base_counts:
                continue
            sample, neighbors = comparable_prices(train, row)
            if len(sample) < 30:
                continue
            pred50weighted = math.expm1(float(model50.predict(test_features[row_index:row_index+1])[0]))
            pred50raw = math.expm1(float(model50_raw.predict(test_features[row_index:row_index+1])[0]))
            band = "ge10" if len(neighbors) >= 10 else "lt10"
            neighbor_bands[band]["balanced"].append((pred50weighted, row["price"]))
            neighbor_bands[band]["raw"].append((pred50raw, row["price"]))
            if len(neighbors) < 10:
                continue
            prices = [item["price"] for item in neighbors]
            p25 = quantile(prices, .25)
            pred25 = math.expm1(float(model_balanced.predict(test_features[row_index:row_index+1])[0]))
            pred25raw = math.expm1(float(model_raw.predict(test_features[row_index:row_index+1])[0]))
            pred50 = pred50weighted
            eligible += 1
            comp_actual.append((p25, row["price"]))
            med_actual.append((sorted(prices)[len(prices)//2], row["price"]))
            model25_balanced.append((pred25, row["price"]))
            model25_raw.append((pred25raw, row["price"]))
            model50_actual.append((pred50, row["price"]))
        def metrics(pairs):
            if not pairs:
                return {"n": 0, "medianAbsErrorCoins": None, "over20pct": None}
            errors = [abs(a - b) for a, b in pairs]
            return {"n": len(pairs), "medianAbsErrorCoins": round(quantile(errors, .5)),
                    "over20pct": round(sum(a > b * 1.2 for a, b in pairs) / len(pairs), 5)}
        reports.append({
            "trainRows": len(train), "testRows": len(test),
            "testFrom": test[0]["at"], "testTo": test[-1]["at"],
            "eligibleComparableCount": eligible,
            "neighborP25": metrics(comp_actual), "neighborMedian": metrics(med_actual),
            "modelP25BuyerBalanced": metrics(model25_balanced),
            "modelP25Raw": metrics(model25_raw), "modelP50BuyerBalanced": metrics(model50_actual),
            "p50ByNeighborBandBuyerBalanced": {key: metrics(value["balanced"]) for key, value in neighbor_bands.items()},
            "p50ByNeighborBandRaw": {key: metrics(value["raw"]) for key, value in neighbor_bands.items()},
            "modelMaxTestAt": max(r["at"] for r in train),
        })
    return reports


def main():
    args = parse_args()
    if args.libs:
        sys.path.insert(0, str(args.libs.resolve()))
    try:
        import numpy  # noqa: F401
        import sklearn
    except ImportError as error:
        raise SystemExit("Instale numpy e scikit-learn ou informe --libs <pasta>") from error

    rows = clean_rows(args.csv)
    if len(rows) < 100:
        raise SystemExit("Amostra pequena demais para treinar o modelo.")
    report = evaluate(rows)
    if len(report) < 3:
        raise SystemExit("Não foi possível formar três janelas temporais.")

    species = sorted({r["species"] for r in rows if not r["shiny"]})
    trainable = [r for r in rows if not r["shiny"]]
    q25, q25_raw = fit(trainable, species, .25, True), fit(trainable, species, .25, False)
    q50, q50_raw = fit(trainable, species, .50, True), fit(trainable, species, .50, False)
    buyer_stats = {}
    species_buyers = {}
    for row in trainable:
        buyer = row.get("_buyer", "")
        if buyer:
            species_buyers.setdefault(row["species"], {}).setdefault(buyer, []).append(row["price"])
    for name, grouped in species_buyers.items():
        prices = [r["price"] for r in trainable if r["species"] == name]
        buyer_medians = [quantile(values, .5) for values in grouped.values()]
        raw_median = quantile(prices, .5)
        buyer_median = quantile(buyer_medians, .5)
        top3_share = sum(sorted((len(v) for v in grouped.values()), reverse=True)[:3]) / max(1, len(prices))
        sensitivity = buyer_median / raw_median if raw_median > 0 else None
        buyer_stats[name] = {
            "sales": len(prices), "buyers": len(grouped), "top3BuyerShare": round(top3_share, 5),
            "saleMedian": round(raw_median), "buyerMedianMedian": round(buyer_median),
            "buyerMedianRatio": round(sensitivity, 5) if sensitivity is not None else None,
            "concentrationWarning": top3_share >= .30 or (sensitivity is not None and abs(sensitivity - 1) >= .15),
        }
    all_buyer_counts = Counter(row.get("_buyer", "") for row in trainable if row.get("_buyer"))
    global_top10 = sum(sorted(all_buyer_counts.values(), reverse=True)[:10]) / max(1, len(trainable))
    compiled = {"schema": 1, "sourceRows": len(rows), "trainedRows": len(trainable),
                "algorithm": "HistGradientBoostingRegressor quantile on log1p(price), species one-hot",
                "buyerWeighting": "Each species/buyer pair has equal total training weight; buyer keys are discarded before serialization.",
                "sklearnVersion": sklearn.__version__, "trainingMinAt": rows[0]["at"],
                "trainingMaxAt": rows[-1]["at"],
                "historyCoverage": {"currency": "Coins", "fromAt": rows[0]["at"], "toAt": rows[-1]["at"],
                                    "rows": len(rows), "zMoveKnown": False, "aoeTmKnown": False,
                                    "refinementKnown": False, "individualIVsKnown": False},
                "speciesCounts": dict(Counter(r["species"] for r in trainable)),
                "marketStats": buyer_stats,
                "buyerConcentration": {"buyers": len(all_buyer_counts), "top10Share": round(global_top10, 5),
                                       "interpretation": " concentração comercial; não identifica automação ou comportamento individual"},
                "quantiles": {"p25BuyerBalanced": compile_model(q25, species, .25),
                              "p25Raw": compile_model(q25_raw, species, .25),
                              "p50BuyerBalanced": compile_model(q50, species, .50),
                              "p50Raw": compile_model(q50_raw, species, .50)}}
    args.output.mkdir(parents=True, exist_ok=True)
    safe_rows = public_rows(rows)
    (args.output / "sales.json").write_text(json.dumps(safe_rows, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    (args.output / "model.json").write_text(json.dumps(compiled, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    (args.output / "validation.json").write_text(json.dumps({
        "validation": report, "sourceRows": len(rows), "sanitizedRows": len(rows),
        "training": {"rows": len(trainable), "species": len(species),
                     "minAt": rows[0]["at"], "maxAt": rows[-1]["at"]},
        "noIdentities": True,
        "buyerStats": {"buyers": len(all_buyer_counts), "top10Share": round(global_top10, 5)},
    }, ensure_ascii=False, indent=2), encoding="utf-8")

    comparison = trainable[-1]
    models_to_compare = [("p25BuyerBalanced", q25), ("p25Raw", q25_raw),
                         ("p50BuyerBalanced", q50), ("p50Raw", q50_raw)]
    for key, model in models_to_compare:
        py_value = math.expm1(float(model.predict(features([comparison], species)[0])[0]))
        js_value = js_predict(compiled["quantiles"][key], comparison)
        tolerance = max(1e-4, abs(py_value) * 1e-10)
        if abs(py_value - js_value) > tolerance:
            raise AssertionError(f"JS/Python divergiram: {py_value} vs {js_value}")
    parity = {"query": {key: comparison[key] for key in
                        ("species", "level", "iv", "power", "note", "quality")},
              "expected": {key: math.expm1(float(estimator.predict(
                  features([comparison], species)[0])[0]))
                           for key, estimator in models_to_compare}}
    (args.output / "parity.json").write_text(json.dumps(parity, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Treino compilado com {len(trainable)} vendas, {len(species)} espécies/variantes; scikit-learn {sklearn.__version__}.")
    print(json.dumps(report, ensure_ascii=False, indent=2))
    print(f"Artefatos sanitizados gravados em {args.output.resolve()}")


if __name__ == "__main__":
    main()
