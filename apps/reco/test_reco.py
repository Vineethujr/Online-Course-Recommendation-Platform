from fastapi.testclient import TestClient
from app import app

client = TestClient(app)


def test_health():
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    assert body["courses"] >= 1


def test_load_and_hybrid_recommendations():
    payload = {
        "courses": [
            {"id": "c1", "title": "Intro to Python", "desc": "Learn Python basics", "tags": ["python"], "skills": ["Python"]},
            {"id": "c2", "title": "FastAPI Microservices", "desc": "Build Python APIs with FastAPI", "tags": ["python", "api"], "skills": ["Python", "FastAPI"]},
            {"id": "c3", "title": "Docker & Kubernetes", "desc": "Container orchestration", "tags": ["devops"], "skills": ["Docker"]},
        ],
        "events": [
            {"user_id": "u1", "course_id": "c1", "event": "enroll", "ts": ""},
            {"user_id": "u2", "course_id": "c1", "event": "enroll", "ts": ""},
            {"user_id": "u2", "course_id": "c2", "event": "enroll", "ts": ""},
        ],
    }
    load_res = client.post("/_load", json=payload)
    assert load_res.status_code == 200
    assert load_res.json()["courses"] == 3

    # Warm user u1 already took c1 -> should recommend c2 over c3
    rec_u1 = client.get("/recommend/user?user_id=u1&k=5")
    assert rec_u1.status_code == 200
    items = rec_u1.json()["items"]
    assert "c1" not in items
    assert items[0] == "c2"

    # Cold-start user u_new -> popularity fallback
    rec_cold = client.get("/recommend/user?user_id=u_new&k=5")
    assert rec_cold.status_code == 200
    assert rec_cold.json()["strategy"] == "cold_start_popular"
    assert len(rec_cold.json()["items"]) == 3


def test_similar_and_skillgap():
    sim_res = client.get("/recommend/similar?course_id=c1&k=2")
    assert sim_res.status_code == 200
    assert "c1" not in sim_res.json()["items"]
    assert sim_res.json()["items"][0] == "c2"

    gap_res = client.post(
        "/recommend/skillgap",
        json={"user_skills": ["Python"], "target_skills": ["Python", "Docker"], "k": 5},
    )
    assert gap_res.status_code == 200
    body = gap_res.json()
    assert "Docker" in body["missing_skills"]
    assert "c3" in body["items"]
