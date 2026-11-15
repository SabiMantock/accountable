def test_health_answers(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_stages_match_stage_1(client):
    stages = client.get("/api/stages").json()
    assert [(s["key"], s["name"], s["probability"], s["open"]) for s in stages] == [
        ("new", "New", 5, True),
        ("qualified", "Qualified", 20, True),
        ("proposal", "Proposal", 40, True),
        ("negotiation", "Negotiation", 70, True),
        ("won", "Won", 100, False),
        ("lost", "Lost", 0, False),
    ]


def test_unknown_api_path_is_404(client):
    assert client.get("/api/nothing-here").status_code == 404


def test_answers_only_requests_addressed_to_this_computer(client):
    """A page using DNS rebinding sends its own name as the Host; it gets nothing."""
    for host in ("127.0.0.1:8000", "localhost:8000"):
        assert client.get("/api/health", headers={"host": host}).status_code == 200
    response = client.get("/api/contacts", headers={"host": "attacker.example:8000"})
    assert response.status_code == 400
    assert "attacker" not in response.text
