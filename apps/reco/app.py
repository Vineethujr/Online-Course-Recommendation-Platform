from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any, Optional

import numpy as np
import pandas as pd
from fastapi import FastAPI
from pydantic import BaseModel, Field
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

try:
    import implicit  # type: ignore
    HAS_IMPLICIT = True
except Exception:
    HAS_IMPLICIT = False

app = FastAPI(title="LMS Hybrid Recommender Service", version="1.0.0")

EVENT_WEIGHTS = {
    "view": 1.0,
    "reco_click": 1.5,
    "wishlist": 2.0,
    "start_lesson": 2.5,
    "enroll": 3.0,
    "finish_lesson": 4.0,
    "rate": 4.0,
}

COURSES: pd.DataFrame = pd.DataFrame()
EVENTS: pd.DataFrame = pd.DataFrame()
TFIDF: Optional[TfidfVectorizer] = None
X_MATRIX = None
SIM_MATRIX: Optional[np.ndarray] = None
COURSE_INDEX: dict[str, int] = {}
COOC_SCORES: dict[str, dict[str, float]] = {}
POPULARITY: dict[str, float] = {}


class LoadPayload(BaseModel):
    courses: list[dict[str, Any]] = Field(default_factory=list)
    events: list[dict[str, Any]] = Field(default_factory=list)


class SkillGapPayload(BaseModel):
    user_skills: list[str] = Field(default_factory=list)
    target_skills: list[str] = Field(default_factory=list)
    k: int = 12


def _normalize_courses(courses: list[dict[str, Any]]) -> pd.DataFrame:
    df = pd.DataFrame(courses)
    if df.empty:
        return pd.DataFrame(columns=["id", "title", "desc", "tags", "skills", "level"])
    for col, default in [("title", ""), ("desc", ""), ("tags", ""), ("level", "BEGINNER")]:
        if col not in df.columns:
            df[col] = default
        df[col] = df[col].fillna(default)
    if "skills" not in df.columns:
        df["skills"] = [[] for _ in range(len(df))]
    df["skills"] = df["skills"].apply(lambda x: x if isinstance(x, list) else [])
    df["tags_str"] = df["tags"].apply(lambda x: " ".join(x) if isinstance(x, list) else str(x))
    df["skills_str"] = df["skills"].apply(lambda x: " ".join(str(s) for s in x))
    return df.reset_index(drop=True)


def _normalize_events(events: list[dict[str, Any]]) -> pd.DataFrame:
    df = pd.DataFrame(events)
    if df.empty:
        return pd.DataFrame(columns=["user_id", "course_id", "event", "ts"])
    for col in ("user_id", "course_id", "event"):
        if col not in df.columns:
            df[col] = ""
        df[col] = df[col].fillna("").astype(str)
    return df


def _rebuild_models(courses: list[dict[str, Any]], events: list[dict[str, Any]]) -> dict[str, Any]:
    global COURSES, EVENTS, TFIDF, X_MATRIX, SIM_MATRIX, COURSE_INDEX, COOC_SCORES, POPULARITY

    COURSES = _normalize_courses(courses)
    EVENTS = _normalize_events(events)
    COURSE_INDEX = {cid: idx for idx, cid in enumerate(COURSES["id"].tolist())} if not COURSES.empty else {}

    if not COURSES.empty:
        corpus = (
            COURSES["title"].astype(str)
            + " "
            + COURSES["desc"].astype(str)
            + " "
            + COURSES["tags_str"].astype(str)
            + " "
            + COURSES["skills_str"].astype(str)
        )
        TFIDF = TfidfVectorizer(max_features=20000, ngram_range=(1, 2))
        X_MATRIX = TFIDF.fit_transform(corpus)
        SIM_MATRIX = cosine_similarity(X_MATRIX)
    else:
        TFIDF = None
        X_MATRIX = None
        SIM_MATRIX = None

    # Build weighted popularity & item-item co-occurrence from events
    POPULARITY = {}
    COOC_SCORES = {}
    if not EVENTS.empty:
        user_items: dict[str, dict[str, float]] = {}
        for _, row in EVENTS.iterrows():
            uid = row["user_id"]
            cid = row["course_id"]
            w = EVENT_WEIGHTS.get(row["event"], 1.0)
            POPULARITY[cid] = POPULARITY.get(cid, 0.0) + w
            user_items.setdefault(uid, {})
            user_items[uid][cid] = max(user_items[uid].get(cid, 0.0), w)

        for _, items in user_items.items():
            cids = list(items.keys())
            for i in range(len(cids)):
                a = cids[i]
                COOC_SCORES.setdefault(a, {})
                for j in range(len(cids)):
                    if i == j:
                        continue
                    b = cids[j]
                    COOC_SCORES[a][b] = COOC_SCORES[a].get(b, 0.0) + min(items[a], items[b])

    return {"ok": True, "courses": len(COURSES), "events": len(EVENTS), "implicit": HAS_IMPLICIT}


def _load_seed_on_boot():
    candidates = [
        Path(__file__).resolve().parents[2] / "infra" / "seed" / "seed-data.json",
        Path(os.getcwd()) / "infra" / "seed" / "seed-data.json",
    ]
    for p in candidates:
        if p.exists():
            data = json.loads(p.read_text(encoding="utf-8"))
            courses = data.get("courses", [])
            events = [
                {
                    "user_id": e.get("userId", ""),
                    "course_id": e.get("courseId", ""),
                    "event": e.get("event", "view"),
                    "ts": "",
                }
                for e in data.get("interactions", [])
            ]
            _rebuild_models(courses, events)
            break


_load_seed_on_boot()


def item_item_candidates(seed_id: str, k: int = 12) -> list[str]:
    if COURSES.empty or seed_id not in COURSE_INDEX or SIM_MATRIX is None:
        return []
    ix = COURSE_INDEX[seed_id]
    content_sims = SIM_MATRIX[ix]
    cooc = COOC_SCORES.get(seed_id, {})
    max_cooc = max(cooc.values()) if cooc else 1.0

    scored: list[tuple[str, float]] = []
    for j, cid in enumerate(COURSES["id"].tolist()):
        if cid == seed_id:
            continue
        c_sim = float(content_sims[j])
        b_sim = cooc.get(cid, 0.0) / max_cooc if max_cooc > 0 else 0.0
        score = 0.6 * c_sim + 0.4 * b_sim
        scored.append((cid, score))

    scored.sort(key=lambda x: x[1], reverse=True)
    return [cid for cid, _ in scored[:k]]


@app.get("/health")
def health():
    return {"ok": True, "courses": len(COURSES), "events": len(EVENTS)}


@app.post("/_load")
def load(payload: LoadPayload):
    return _rebuild_models(payload.courses, payload.events)


@app.get("/recommend/user")
def recommend_user(user_id: str, k: int = 12):
    if COURSES.empty:
        return {"items": [], "strategy": "empty"}

    all_ids = COURSES["id"].tolist()
    hist_df = EVENTS[EVENTS["user_id"] == user_id] if not EVENTS.empty else pd.DataFrame()
    hist = hist_df["course_id"].unique().tolist() if not hist_df.empty else []
    hist_set = set(hist)

    if not hist:
        # Cold-start: top popular blended with level/skill diversity
        ranked = sorted(all_ids, key=lambda cid: POPULARITY.get(cid, 0.0), reverse=True)
        return {"items": ranked[:k], "strategy": "cold_start_popular"}

    scores: dict[str, float] = {cid: 0.0 for cid in all_ids if cid not in hist_set}
    max_pop = max(POPULARITY.values()) if POPULARITY else 1.0

    # Gather user's learned skills for subtle skill-continuity boost
    user_skills: set[str] = set()
    for cid in hist:
        if cid in COURSE_INDEX:
            user_skills.update(COURSES.iloc[COURSE_INDEX[cid]]["skills"])

    for cid in hist:
        if cid not in COURSE_INDEX:
            continue
        ix = COURSE_INDEX[cid]
        sims = SIM_MATRIX[ix] if SIM_MATRIX is not None else np.zeros(len(all_ids))
        cooc = COOC_SCORES.get(cid, {})
        max_cooc = max(cooc.values()) if cooc else 1.0

        for candidate in list(scores.keys()):
            j = COURSE_INDEX[candidate]
            content_score = float(sims[j])
            collab_score = cooc.get(candidate, 0.0) / max_cooc if max_cooc > 0 else 0.0
            pop_score = POPULARITY.get(candidate, 0.0) / max_pop if max_pop > 0 else 0.0
            cand_skills = set(COURSES.iloc[j]["skills"])
            skill_overlap = len(user_skills & cand_skills) / max(1, len(cand_skills))
            scores[candidate] += 0.45 * collab_score + 0.35 * content_score + 0.1 * pop_score + 0.1 * skill_overlap

    ranked = [cid for cid, _ in sorted(scores.items(), key=lambda x: x[1], reverse=True)]
    return {"items": ranked[:k], "strategy": "hybrid"}


@app.get("/recommend/similar")
def recommend_similar(course_id: str, k: int = 12):
    return {"items": item_item_candidates(course_id, k=k)}


@app.post("/recommend/skillgap")
def skill_gap(payload: SkillGapPayload):
    if COURSES.empty:
        return {"items": [], "missing_skills": []}

    user_norm = {s.strip().lower() for s in payload.user_skills if s.strip()}
    missing = [s for s in payload.target_skills if s.strip().lower() not in user_norm]
    missing_norm = {s.lower() for s in missing}

    if not missing_norm:
        ranked = sorted(COURSES["id"].tolist(), key=lambda cid: POPULARITY.get(cid, 0.0), reverse=True)
        return {"items": ranked[: payload.k], "missing_skills": []}

    rows = []
    for _, row in COURSES.iterrows():
        c_skills_norm = {str(s).lower() for s in row["skills"]}
        coverage = len(c_skills_norm & missing_norm)
        if coverage > 0:
            pop = POPULARITY.get(row["id"], 0.0)
            rows.append((row["id"], coverage, pop))

    rows.sort(key=lambda x: (x[1], x[2]), reverse=True)
    return {
        "items": [cid for cid, _, _ in rows[: payload.k]],
        "missing_skills": missing,
    }
