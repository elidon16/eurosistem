"""
Test suite for AI MEGA Part 4: AI Dashboard & Certificates Management
Tests:
- GET /api/ai/dashboard - AI dashboard with KPIs and insights
- GET /api/ai/predictive-alerts - Predictive alerts endpoint
- GET /api/ai/weekly-report - Weekly AI report
- GET /api/certificates/types - Certificate types configuration
- POST /api/certificates - Create certificate
- GET /api/certificates/all - List all certificates
- GET /api/certificates/expiring-dashboard - Expiring certificates dashboard
- PUT /api/certificates/{id} - Update certificate
- DELETE /api/certificates/{id} - Delete certificate
"""

import pytest
import requests
import os
from datetime import datetime, timedelta
import uuid

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL')

class TestAuth:
    """Helper class for authentication"""
    
    @staticmethod
    def get_token():
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "dirigente",
            "password": "dirigente123"
        })
        assert response.status_code == 200, f"Login failed: {response.text}"
        return response.json()["access_token"]

    @staticmethod
    def get_headers():
        token = TestAuth.get_token()
        return {
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json"
        }


class TestCertificateTypes:
    """Test certificate types configuration endpoint"""
    
    def test_get_certificate_types(self):
        """Test GET /api/certificates/types - returns worker and vehicle certificate types"""
        headers = TestAuth.get_headers()
        response = requests.get(f"{BASE_URL}/api/certificates/types", headers=headers)
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        data = response.json()
        
        # Verify structure
        assert "workers" in data, "Response should have 'workers' key"
        assert "vehicles" in data, "Response should have 'vehicles' key"
        assert isinstance(data["workers"], list), "workers should be a list"
        assert isinstance(data["vehicles"], list), "vehicles should be a list"
        
        # Verify worker certificate types exist
        assert len(data["workers"]) > 0, "Should have worker certificate types"
        worker_type = data["workers"][0]
        assert "id" in worker_type, "Worker type should have 'id'"
        assert "name" in worker_type, "Worker type should have 'name'"
        assert "validity_months" in worker_type, "Worker type should have 'validity_months'"
        
        # Verify vehicle certificate types exist
        assert len(data["vehicles"]) > 0, "Should have vehicle certificate types"
        print(f"SUCCESS: Found {len(data['workers'])} worker types, {len(data['vehicles'])} vehicle types")


class TestCertificateCRUD:
    """Test certificate CRUD operations"""
    
    @pytest.fixture
    def test_worker_id(self):
        """Get a worker ID for testing"""
        headers = TestAuth.get_headers()
        response = requests.get(f"{BASE_URL}/api/users?role=operaio", headers=headers)
        if response.status_code == 200 and len(response.json()) > 0:
            return response.json()[0]["id"]
        # Create a test user if none exists
        return None
    
    def test_create_certificate(self, test_worker_id):
        """Test POST /api/certificates - create new certificate"""
        headers = TestAuth.get_headers()
        
        # Get a worker ID
        response = requests.get(f"{BASE_URL}/api/users", headers=headers)
        assert response.status_code == 200
        users = response.json()
        
        if not users:
            pytest.skip("No users available for certificate testing")
        
        worker_id = users[0]["id"]
        
        # Create certificate
        future_date = (datetime.now() + timedelta(days=365)).strftime("%Y-%m-%d")
        today_str = datetime.now().strftime("%Y-%m-%d")
        
        cert_data = {
            "entity_type": "worker",
            "entity_id": worker_id,
            "certificate_type": "visita_medica",
            "issue_date": today_str,
            "expiry_date": future_date,
            "notes": "TEST_CERT_AI_MEGA_PART4"
        }
        
        response = requests.post(f"{BASE_URL}/api/certificates", json=cert_data, headers=headers)
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        
        data = response.json()
        assert "id" in data, "Response should have certificate ID"
        assert data["entity_type"] == "worker", "Entity type should be worker"
        assert data["certificate_type"] == "visita_medica", "Certificate type mismatch"
        assert data["status"] == "active", "New certificate should be active"
        
        print(f"SUCCESS: Created certificate {data['id']}")
        return data["id"]

    def test_get_all_certificates(self):
        """Test GET /api/certificates/all - list certificates"""
        headers = TestAuth.get_headers()
        response = requests.get(f"{BASE_URL}/api/certificates/all", headers=headers)
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        data = response.json()
        
        assert isinstance(data, list), "Response should be a list"
        print(f"SUCCESS: Found {len(data)} certificates")

    def test_get_all_certificates_with_filters(self):
        """Test GET /api/certificates/all with entity_type filter"""
        headers = TestAuth.get_headers()
        
        # Test with worker filter
        response = requests.get(f"{BASE_URL}/api/certificates/all?entity_type=worker", headers=headers)
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        
        # Test with vehicle filter
        response = requests.get(f"{BASE_URL}/api/certificates/all?entity_type=vehicle", headers=headers)
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        
        # Test with expired status
        response = requests.get(f"{BASE_URL}/api/certificates/all?status=expired", headers=headers)
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        
        print("SUCCESS: All filter combinations work")


class TestCertificateExpiringDashboard:
    """Test certificate expiring dashboard endpoint"""
    
    def test_expiring_dashboard_default(self):
        """Test GET /api/certificates/expiring-dashboard with default 60 days"""
        headers = TestAuth.get_headers()
        response = requests.get(f"{BASE_URL}/api/certificates/expiring-dashboard", headers=headers)
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        data = response.json()
        
        # Verify structure
        assert "summary" in data, "Response should have 'summary'"
        summary = data["summary"]
        assert "total" in summary, "Summary should have 'total'"
        assert "expired" in summary, "Summary should have 'expired'"
        assert "critical" in summary, "Summary should have 'critical'"
        assert "warning" in summary, "Summary should have 'warning'"
        assert "workers_affected" in summary, "Summary should have 'workers_affected'"
        assert "vehicles_affected" in summary, "Summary should have 'vehicles_affected'"
        
        assert "by_type" in data, "Response should have 'by_type'"
        assert "expired" in data, "Response should have 'expired' list"
        assert "critical" in data, "Response should have 'critical' list"
        assert "warning" in data, "Response should have 'warning' list"
        
        print(f"SUCCESS: Dashboard shows {summary['total']} certificates, {summary['expired']} expired, {summary['critical']} critical")

    def test_expiring_dashboard_with_days_param(self):
        """Test GET /api/certificates/expiring-dashboard with custom days"""
        headers = TestAuth.get_headers()
        
        # Test with 30 days
        response = requests.get(f"{BASE_URL}/api/certificates/expiring-dashboard?days=30", headers=headers)
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        
        # Test with 90 days  
        response = requests.get(f"{BASE_URL}/api/certificates/expiring-dashboard?days=90", headers=headers)
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        
        print("SUCCESS: Custom days parameter works")


class TestCertificateUpdateDelete:
    """Test certificate update and delete operations"""
    
    def test_update_certificate(self):
        """Test PUT /api/certificates/{id} - update certificate"""
        headers = TestAuth.get_headers()
        
        # First create a certificate to update
        users_response = requests.get(f"{BASE_URL}/api/users", headers=headers)
        if users_response.status_code != 200 or len(users_response.json()) == 0:
            pytest.skip("No users available for testing")
        
        worker_id = users_response.json()[0]["id"]
        
        # Create certificate
        future_date = (datetime.now() + timedelta(days=365)).strftime("%Y-%m-%d")
        today_str = datetime.now().strftime("%Y-%m-%d")
        
        cert_data = {
            "entity_type": "worker",
            "entity_id": worker_id,
            "certificate_type": "sicurezza_lavoro",
            "issue_date": today_str,
            "expiry_date": future_date,
            "notes": "TEST_UPDATE_CERT"
        }
        
        create_response = requests.post(f"{BASE_URL}/api/certificates", json=cert_data, headers=headers)
        if create_response.status_code != 200:
            pytest.skip(f"Could not create certificate: {create_response.text}")
        
        cert_id = create_response.json()["id"]
        
        # Update the certificate
        new_expiry = (datetime.now() + timedelta(days=730)).strftime("%Y-%m-%d")
        update_data = {
            "expiry_date": new_expiry,
            "notes": "TEST_UPDATED_NOTES"
        }
        
        response = requests.put(f"{BASE_URL}/api/certificates/{cert_id}", json=update_data, headers=headers)
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        
        data = response.json()
        assert data.get("expiry_date") == new_expiry, "Expiry date should be updated"
        assert data.get("notes") == "TEST_UPDATED_NOTES", "Notes should be updated"
        
        print(f"SUCCESS: Updated certificate {cert_id}")
        
        # Cleanup
        requests.delete(f"{BASE_URL}/api/certificates/{cert_id}", headers=headers)

    def test_delete_certificate(self):
        """Test DELETE /api/certificates/{id} - delete certificate"""
        headers = TestAuth.get_headers()
        
        # First create a certificate to delete
        users_response = requests.get(f"{BASE_URL}/api/users", headers=headers)
        if users_response.status_code != 200 or len(users_response.json()) == 0:
            pytest.skip("No users available for testing")
        
        worker_id = users_response.json()[0]["id"]
        
        # Create certificate
        future_date = (datetime.now() + timedelta(days=365)).strftime("%Y-%m-%d")
        today_str = datetime.now().strftime("%Y-%m-%d")
        
        cert_data = {
            "entity_type": "worker",
            "entity_id": worker_id,
            "certificate_type": "primo_soccorso",
            "issue_date": today_str,
            "expiry_date": future_date,
            "notes": "TEST_DELETE_CERT"
        }
        
        create_response = requests.post(f"{BASE_URL}/api/certificates", json=cert_data, headers=headers)
        if create_response.status_code != 200:
            pytest.skip(f"Could not create certificate: {create_response.text}")
        
        cert_id = create_response.json()["id"]
        
        # Delete the certificate
        response = requests.delete(f"{BASE_URL}/api/certificates/{cert_id}", headers=headers)
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        
        # Verify deletion
        get_response = requests.get(f"{BASE_URL}/api/certificates/all", headers=headers)
        assert response.status_code == 200
        certs = get_response.json()
        deleted_exists = any(c.get("id") == cert_id for c in certs)
        assert not deleted_exists, "Certificate should be deleted"
        
        print(f"SUCCESS: Deleted certificate {cert_id}")


class TestAIDashboard:
    """Test AI Dashboard endpoint"""
    
    def test_ai_dashboard(self):
        """Test GET /api/ai/dashboard - comprehensive AI dashboard"""
        headers = TestAuth.get_headers()
        response = requests.get(f"{BASE_URL}/api/ai/dashboard", headers=headers)
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        data = response.json()
        
        # Verify main structure
        assert "date" in data, "Response should have 'date'"
        assert "kpis" in data, "Response should have 'kpis'"
        assert "operations" in data, "Response should have 'operations'"
        assert "certificates" in data, "Response should have 'certificates'"
        assert "predictions" in data, "Response should have 'predictions'"
        assert "ai_insights" in data, "Response should have 'ai_insights'"
        assert "alerts" in data, "Response should have 'alerts'"
        
        # Verify KPIs structure
        kpis = data["kpis"]
        assert "revenue_month" in kpis, "KPIs should have 'revenue_month'"
        assert "revenue_trend" in kpis, "KPIs should have 'revenue_trend'"
        assert "gross_profit" in kpis, "KPIs should have 'gross_profit'"
        assert "margin_pct" in kpis, "KPIs should have 'margin_pct'"
        
        # Verify operations structure
        ops = data["operations"]
        assert "active_sites" in ops, "Operations should have 'active_sites'"
        assert "workers_today" in ops, "Operations should have 'workers_today'"
        assert "attendance_rate" in ops, "Operations should have 'attendance_rate'"
        
        # Verify certificates summary
        certs = data["certificates"]
        assert "expiring_30_days" in certs, "Certificates should have 'expiring_30_days'"
        assert "critical" in certs, "Certificates should have 'critical'"
        assert "expired" in certs, "Certificates should have 'expired'"
        
        # Verify predictions
        pred = data["predictions"]
        assert "monthly_revenue_forecast" in pred, "Predictions should have 'monthly_revenue_forecast'"
        assert "cash_flow_warning" in pred, "Predictions should have 'cash_flow_warning'"
        assert "staffing_adequate" in pred, "Predictions should have 'staffing_adequate'"
        
        # AI insights should be a string
        assert isinstance(data["ai_insights"], str), "AI insights should be a string"
        
        print(f"SUCCESS: AI Dashboard loaded with {ops['active_sites']} active sites, €{kpis['revenue_month']} revenue")


class TestPredictiveAlerts:
    """Test predictive alerts endpoint"""
    
    def test_predictive_alerts(self):
        """Test GET /api/ai/predictive-alerts - AI-generated alerts"""
        headers = TestAuth.get_headers()
        response = requests.get(f"{BASE_URL}/api/ai/predictive-alerts", headers=headers)
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        data = response.json()
        
        # Verify structure
        assert "generated_at" in data, "Response should have 'generated_at'"
        assert "total_alerts" in data, "Response should have 'total_alerts'"
        assert "by_severity" in data, "Response should have 'by_severity'"
        assert "alerts" in data, "Response should have 'alerts'"
        
        # Verify by_severity structure
        severity = data["by_severity"]
        assert "critical" in severity, "by_severity should have 'critical'"
        assert "high" in severity, "by_severity should have 'high'"
        assert "medium" in severity, "by_severity should have 'medium'"
        
        # Verify alerts is a list
        assert isinstance(data["alerts"], list), "alerts should be a list"
        
        # If there are alerts, verify structure
        if data["alerts"]:
            alert = data["alerts"][0]
            assert "type" in alert, "Alert should have 'type'"
            assert "severity" in alert, "Alert should have 'severity'"
            assert "message" in alert, "Alert should have 'message'"
        
        print(f"SUCCESS: Predictive alerts returned {data['total_alerts']} alerts")


class TestWeeklyReport:
    """Test weekly AI report endpoint"""
    
    def test_weekly_report(self):
        """Test GET /api/ai/weekly-report - generate weekly AI report"""
        headers = TestAuth.get_headers()
        response = requests.get(f"{BASE_URL}/api/ai/weekly-report", headers=headers, timeout=60)
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        data = response.json()
        
        # Verify structure
        assert "period" in data, "Response should have 'period'"
        assert "metrics" in data, "Response should have 'metrics'"
        assert "report" in data, "Response should have 'report'"
        
        # Verify period
        period = data["period"]
        assert "start" in period, "Period should have 'start'"
        assert "end" in period, "Period should have 'end'"
        
        # Verify metrics
        metrics = data["metrics"]
        assert "revenue" in metrics, "Metrics should have 'revenue'"
        assert "expenses" in metrics, "Metrics should have 'expenses'"
        assert "labor_hours" in metrics, "Metrics should have 'labor_hours'"
        
        # Report should be a string
        assert isinstance(data["report"], str), "Report should be a string"
        
        print(f"SUCCESS: Weekly report generated for {period['start']} to {period['end']}")


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
