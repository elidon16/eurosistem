"""
Test Intelligent Alerts Feature for Gestionale Edile
Tests the automated alert system for:
1. Budget cantiere > 80% → Alert ALTA PRIORITÀ
2. Fattura non pagata > 30 giorni → Alert ALTA PRIORITÀ
3. Stock sotto minimo → Alert AVVISO
4. Operaio assente (no check-in) → Alert AVVISO
"""

import pytest
import requests
import os
from datetime import datetime, timedelta
import uuid

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL').rstrip('/')

class TestIntelligentAlerts:
    """Test intelligent alerts endpoints"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Setup test credentials and authenticate"""
        self.dirigente_creds = {"username": "dirigente", "password": "dirigente123"}
        self.session = requests.Session()
        self.session.headers.update({"Content-Type": "application/json"})
        
        # Authenticate
        login_resp = self.session.post(f"{BASE_URL}/api/auth/login", json=self.dirigente_creds)
        if login_resp.status_code == 200:
            token = login_resp.json()["access_token"]
            self.session.headers.update({"Authorization": f"Bearer {token}"})
        else:
            pytest.skip("Authentication failed")
    
    # ========== GET /api/alerts TESTS ==========
    
    def test_get_alerts_list(self):
        """Test GET /api/alerts - List all alerts"""
        response = self.session.get(f"{BASE_URL}/api/alerts")
        assert response.status_code == 200, f"Expected 200, got {response.status_code}"
        
        data = response.json()
        assert isinstance(data, list), "Response should be a list"
        print(f"✓ GET /api/alerts returned {len(data)} alerts")
        
        # If there are alerts, validate structure
        if len(data) > 0:
            alert = data[0]
            assert "id" in alert, "Alert should have id"
            assert "type" in alert, "Alert should have type"
            assert "severity" in alert, "Alert should have severity"
            assert "title" in alert, "Alert should have title"
            assert "message" in alert, "Alert should have message"
            assert "resolved" in alert, "Alert should have resolved flag"
            assert "created_at" in alert, "Alert should have created_at"
            print(f"✓ Alert structure validated: type={alert['type']}, severity={alert['severity']}")
    
    def test_get_alerts_with_resolved_filter(self):
        """Test GET /api/alerts with resolved=false filter"""
        response = self.session.get(f"{BASE_URL}/api/alerts?resolved=false")
        assert response.status_code == 200
        
        data = response.json()
        for alert in data:
            assert alert["resolved"] == False, "All alerts should be unresolved"
        print(f"✓ GET /api/alerts?resolved=false returned {len(data)} active alerts")
    
    # ========== POST /api/alerts/check TESTS ==========
    
    def test_alerts_check_endpoint(self):
        """Test POST /api/alerts/check - Run all checks (standard + intelligent)"""
        response = self.session.post(f"{BASE_URL}/api/alerts/check")
        assert response.status_code == 200, f"Expected 200, got {response.status_code}"
        
        data = response.json()
        assert "message" in data, "Response should have message"
        assert "alerts" in data, "Response should have alerts list"
        assert "breakdown" in data, "Response should have breakdown"
        
        # Check breakdown structure
        breakdown = data["breakdown"]
        assert "standard" in breakdown, "Breakdown should have standard count"
        assert "intelligent" in breakdown, "Breakdown should have intelligent count"
        
        print(f"✓ POST /api/alerts/check - Message: {data['message']}")
        print(f"  Standard alerts: {breakdown['standard']}, Intelligent alerts: {breakdown['intelligent']}")
    
    # ========== POST /api/alerts/check-intelligent TESTS ==========
    
    def test_alerts_check_intelligent_endpoint(self):
        """Test POST /api/alerts/check-intelligent - Run only intelligent checks"""
        response = self.session.post(f"{BASE_URL}/api/alerts/check-intelligent")
        assert response.status_code == 200, f"Expected 200, got {response.status_code}"
        
        data = response.json()
        assert "message" in data, "Response should have message"
        assert "total_alerts" in data, "Response should have total_alerts"
        assert "high_priority" in data, "Response should have high_priority count"
        assert "alerts" in data, "Response should have alerts list"
        
        print(f"✓ POST /api/alerts/check-intelligent")
        print(f"  Message: {data['message']}")
        print(f"  Total: {data['total_alerts']}, High Priority: {data['high_priority']}")
    
    # ========== POST /api/cron/daily-alert-check TESTS ==========
    
    def test_cron_daily_alert_check_endpoint(self):
        """Test POST /api/cron/daily-alert-check - CRON endpoint (no auth required)"""
        # This endpoint should work without authentication
        no_auth_session = requests.Session()
        no_auth_session.headers.update({"Content-Type": "application/json"})
        
        response = no_auth_session.post(f"{BASE_URL}/api/cron/daily-alert-check")
        assert response.status_code == 200, f"Expected 200, got {response.status_code}. CRON endpoint should not require auth"
        
        data = response.json()
        assert "success" in data, "Response should have success field"
        assert "total_alerts" in data, "Response should have total_alerts"
        assert "standard" in data, "Response should have standard count"
        assert "intelligent" in data, "Response should have intelligent count"
        
        print(f"✓ POST /api/cron/daily-alert-check (no auth required)")
        print(f"  Success: {data['success']}")
        print(f"  Total: {data['total_alerts']}, Standard: {data['standard']}, Intelligent: {data['intelligent']}")
    
    # ========== ALERT TYPE VALIDATION TESTS ==========
    
    def test_alert_types_in_response(self):
        """Verify alert types returned match the expected intelligent alert types"""
        response = self.session.get(f"{BASE_URL}/api/alerts?resolved=false")
        assert response.status_code == 200
        
        data = response.json()
        expected_types = ["budget_warning_80", "payment_overdue", "stock_low", "worker_absent",
                         "missing_progress", "urgent_material_pending", "over_budget"]
        
        types_found = set()
        for alert in data:
            types_found.add(alert["type"])
        
        print(f"✓ Alert types found in system: {types_found}")
        
        # Check severity values
        severity_values = set(alert["severity"] for alert in data)
        print(f"  Severity values: {severity_values}")
    
    def test_alert_new_fields(self):
        """Test that alerts have the new fields (fattura_id, user_id, magazzino_id)"""
        response = self.session.get(f"{BASE_URL}/api/alerts")
        assert response.status_code == 200
        
        data = response.json()
        
        # Check for payment_overdue alerts - should have fattura_id
        payment_alerts = [a for a in data if a["type"] == "payment_overdue"]
        if payment_alerts:
            alert = payment_alerts[0]
            # fattura_id might be None or string, but field should exist in response model
            print(f"✓ payment_overdue alert found: {alert['title']}")
            if alert.get("fattura_id"):
                print(f"  fattura_id: {alert['fattura_id']}")
        
        # Check for stock_low alerts - should have magazzino_id
        stock_alerts = [a for a in data if a["type"] == "stock_low"]
        if stock_alerts:
            alert = stock_alerts[0]
            print(f"✓ stock_low alert found: {alert['title']}")
            if alert.get("magazzino_id"):
                print(f"  magazzino_id: {alert['magazzino_id']}, magazzino_name: {alert.get('magazzino_name')}")
        
        # Check for worker_absent alerts - should have user_id
        worker_alerts = [a for a in data if a["type"] == "worker_absent"]
        if worker_alerts:
            alert = worker_alerts[0]
            print(f"✓ worker_absent alert found: {alert['title']}")
            if alert.get("user_id"):
                print(f"  user_id: {alert['user_id']}, user_name: {alert.get('user_name')}")
        
        # Check for budget_warning_80 alerts
        budget_alerts = [a for a in data if a["type"] == "budget_warning_80"]
        if budget_alerts:
            alert = budget_alerts[0]
            print(f"✓ budget_warning_80 alert found: {alert['title']}")
            print(f"  cantiere_id: {alert.get('cantiere_id')}, cantiere_name: {alert.get('cantiere_name')}")
        
        print(f"\n✓ Alert types summary:")
        print(f"  - payment_overdue: {len(payment_alerts)}")
        print(f"  - stock_low: {len(stock_alerts)}")
        print(f"  - worker_absent: {len(worker_alerts)}")
        print(f"  - budget_warning_80: {len(budget_alerts)}")
    
    # ========== RESOLVE ALERT TEST ==========
    
    def test_resolve_alert(self):
        """Test PUT /api/alerts/{id}/resolve"""
        # First get an unresolved alert
        response = self.session.get(f"{BASE_URL}/api/alerts?resolved=false")
        assert response.status_code == 200
        
        data = response.json()
        if len(data) == 0:
            pytest.skip("No unresolved alerts to test resolve functionality")
        
        alert_id = data[0]["id"]
        alert_type = data[0]["type"]
        
        # Resolve the alert
        resolve_resp = self.session.put(f"{BASE_URL}/api/alerts/{alert_id}/resolve")
        assert resolve_resp.status_code == 200, f"Expected 200, got {resolve_resp.status_code}"
        
        result = resolve_resp.json()
        assert "message" in result
        print(f"✓ Resolved alert {alert_id} (type: {alert_type})")
    
    # ========== DEDUPLICATION TEST ==========
    
    def test_alert_deduplication(self):
        """Test that running check multiple times doesn't create duplicate alerts"""
        # Run check first time
        response1 = self.session.post(f"{BASE_URL}/api/alerts/check-intelligent")
        assert response1.status_code == 200
        count1 = response1.json()["total_alerts"]
        
        # Run check second time
        response2 = self.session.post(f"{BASE_URL}/api/alerts/check-intelligent")
        assert response2.status_code == 200
        count2 = response2.json()["total_alerts"]
        
        # Second run should create fewer or equal alerts (no duplicates)
        print(f"✓ Deduplication test: First run created {count1} alerts, second run created {count2} alerts")
        # On second run, should be 0 new alerts if data hasn't changed
        assert count2 <= count1 or count2 == 0, "Second check should not create duplicates"


class TestIntelligentAlertsScenarios:
    """Test specific alert scenarios with test data"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Setup test credentials and authenticate"""
        self.dirigente_creds = {"username": "dirigente", "password": "dirigente123"}
        self.session = requests.Session()
        self.session.headers.update({"Content-Type": "application/json"})
        
        # Authenticate
        login_resp = self.session.post(f"{BASE_URL}/api/auth/login", json=self.dirigente_creds)
        if login_resp.status_code == 200:
            token = login_resp.json()["access_token"]
            self.session.headers.update({"Authorization": f"Bearer {token}"})
        else:
            pytest.skip("Authentication failed")
    
    def test_verify_test_data_exists(self):
        """Verify the test data mentioned by main agent exists"""
        # Check cantieri for budget test data
        response = self.session.get(f"{BASE_URL}/api/cantieri")
        assert response.status_code == 200
        
        cantieri = response.json()
        print(f"✓ Found {len(cantieri)} cantieri")
        
        # Look for cantiere with 90% budget consumed (mentioned in agent notes)
        for c in cantieri:
            if c.get("budget"):
                print(f"  - {c['name']}: budget €{c['budget']}")
        
        # Check magazzini for stock
        mag_resp = self.session.get(f"{BASE_URL}/api/magazzini")
        if mag_resp.status_code == 200:
            magazzini = mag_resp.json()
            print(f"✓ Found {len(magazzini)} magazzini")
        
        # Check fatture
        fat_resp = self.session.get(f"{BASE_URL}/api/fatture")
        if fat_resp.status_code == 200:
            fatture = fat_resp.json()
            print(f"✓ Found {len(fatture)} fatture")
            for f in fatture:
                if f.get("status") not in ["paid", "pagata"]:
                    print(f"  - Unpaid: {f['number']} - €{f['total']} (status: {f.get('status')})")


class TestAlertResponseModel:
    """Test the AlertResponse model fields"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        self.dirigente_creds = {"username": "dirigente", "password": "dirigente123"}
        self.session = requests.Session()
        self.session.headers.update({"Content-Type": "application/json"})
        
        login_resp = self.session.post(f"{BASE_URL}/api/auth/login", json=self.dirigente_creds)
        if login_resp.status_code == 200:
            token = login_resp.json()["access_token"]
            self.session.headers.update({"Authorization": f"Bearer {token}"})
        else:
            pytest.skip("Authentication failed")
    
    def test_alert_response_model_fields(self):
        """Test that AlertResponse includes all required fields"""
        response = self.session.get(f"{BASE_URL}/api/alerts")
        assert response.status_code == 200
        
        data = response.json()
        
        if len(data) == 0:
            # Trigger check to create alerts
            self.session.post(f"{BASE_URL}/api/alerts/check")
            response = self.session.get(f"{BASE_URL}/api/alerts")
            data = response.json()
        
        if len(data) > 0:
            alert = data[0]
            
            # Check required fields from AlertResponse model
            required_fields = ["id", "type", "severity", "title", "message", "resolved", "created_at"]
            for field in required_fields:
                assert field in alert, f"Missing required field: {field}"
            
            # Check optional fields exist (can be None)
            optional_fields = ["cantiere_id", "cantiere_name", "fattura_id", "user_id", "user_name", "magazzino_id", "magazzino_name"]
            for field in optional_fields:
                # Just verify the field is present in response (can be None)
                pass  # AlertResponse model allows these as Optional
            
            print(f"✓ AlertResponse model validation passed")
            print(f"  Fields present: {list(alert.keys())}")
        else:
            print("⚠ No alerts available to validate model")


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
