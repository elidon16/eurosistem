"""
Test EURO SISTEM v3.0 Features:
- Assegnazioni: multiple worker selection, hours_worked, duplicate prevention
- Fatture: PDF/Excel export endpoints
"""

import pytest
import requests
import os
from datetime import datetime, timedelta

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')
if not BASE_URL:
    BASE_URL = "https://obra-manager-30.preview.emergentagent.com"

# Test credentials
DIRIGENTE_CREDS = {"username": "dirigente", "password": "dirigente123"}

class TestAssegnazioni:
    """Test assignment creation with hours_worked and duplicate prevention"""
    
    @pytest.fixture(scope="class")
    def auth_token(self):
        """Get authentication token for dirigente"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json=DIRIGENTE_CREDS)
        assert response.status_code == 200, f"Login failed: {response.text}"
        return response.json()["access_token"]
    
    @pytest.fixture(scope="class")
    def api_client(self, auth_token):
        """Create authenticated session"""
        session = requests.Session()
        session.headers.update({
            "Content-Type": "application/json",
            "Authorization": f"Bearer {auth_token}"
        })
        return session
    
    @pytest.fixture(scope="class")
    def test_data(self, api_client):
        """Get cantiere and operaio IDs for testing"""
        cantieri = api_client.get(f"{BASE_URL}/api/cantieri?status=attivo").json()
        operai = api_client.get(f"{BASE_URL}/api/users?role=operaio").json()
        
        assert len(cantieri) > 0, "No cantieri found for testing"
        assert len(operai) > 0, "No operai found for testing"
        
        return {
            "cantiere_id": cantieri[0]["id"],
            "cantiere_name": cantieri[0]["name"],
            "operaio_id": operai[0]["id"],
            "operaio_name": operai[0]["full_name"]
        }
    
    def test_create_assegnazione_with_hours_worked(self, api_client, test_data):
        """Test creating assignment with hours_worked field"""
        # Use a unique future date to avoid conflicts
        unique_date = (datetime.now() + timedelta(days=30)).strftime("%Y-%m-%d")
        
        payload = {
            "cantiere_id": test_data["cantiere_id"],
            "operaio_id": test_data["operaio_id"],
            "date": unique_date,
            "hours_worked": 6.5,
            "notes": "Test assignment with custom hours"
        }
        
        response = api_client.post(f"{BASE_URL}/api/assegnazioni", json=payload)
        
        # Check status
        assert response.status_code == 200, f"Assignment creation failed: {response.text}"
        
        # Validate response data
        data = response.json()
        assert "id" in data, "Response missing 'id'"
        assert data["hours_worked"] == 6.5, f"Expected hours_worked=6.5, got {data['hours_worked']}"
        assert data["cantiere_id"] == test_data["cantiere_id"]
        assert data["operaio_id"] == test_data["operaio_id"]
        assert data["date"] == unique_date
        
        # Store for cleanup
        TestAssegnazioni.created_assignment_id = data["id"]
        TestAssegnazioni.test_date = unique_date
    
    def test_duplicate_assignment_prevention(self, api_client, test_data):
        """Test that duplicate assignments for same operaio/date are rejected"""
        # Try to create another assignment for same operaio on same date
        payload = {
            "cantiere_id": test_data["cantiere_id"],
            "operaio_id": test_data["operaio_id"],
            "date": TestAssegnazioni.test_date,
            "hours_worked": 8,
            "notes": "Duplicate attempt"
        }
        
        response = api_client.post(f"{BASE_URL}/api/assegnazioni", json=payload)
        
        # Should return 400 with duplicate error
        assert response.status_code == 400, f"Expected 400 for duplicate, got {response.status_code}"
        assert "già assegnato" in response.json().get("detail", "").lower() or "already" in response.json().get("detail", "").lower()
    
    def test_get_assegnazioni_returns_hours_worked(self, api_client):
        """Test that GET assegnazioni includes hours_worked field"""
        response = api_client.get(f"{BASE_URL}/api/assegnazioni")
        
        assert response.status_code == 200
        data = response.json()
        
        # Find our test assignment and verify hours_worked
        test_assignment = next((a for a in data if a.get("id") == TestAssegnazioni.created_assignment_id), None)
        if test_assignment:
            assert "hours_worked" in test_assignment, "hours_worked field missing from response"
            assert test_assignment["hours_worked"] == 6.5
    
    def test_cleanup_assignment(self, api_client):
        """Cleanup: Delete test assignment"""
        if hasattr(TestAssegnazioni, "created_assignment_id"):
            response = api_client.delete(f"{BASE_URL}/api/assegnazioni/{TestAssegnazioni.created_assignment_id}")
            assert response.status_code == 200


class TestFattureExport:
    """Test PDF and Excel export for invoices"""
    
    @pytest.fixture(scope="class")
    def auth_token(self):
        """Get authentication token for dirigente"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json=DIRIGENTE_CREDS)
        assert response.status_code == 200, f"Login failed: {response.text}"
        return response.json()["access_token"]
    
    @pytest.fixture(scope="class")
    def api_client(self, auth_token):
        """Create authenticated session"""
        session = requests.Session()
        session.headers.update({
            "Content-Type": "application/json",
            "Authorization": f"Bearer {auth_token}"
        })
        return session
    
    @pytest.fixture(scope="class")
    def test_fattura_id(self, api_client):
        """Get an existing fattura ID for export testing"""
        response = api_client.get(f"{BASE_URL}/api/fatture")
        assert response.status_code == 200
        
        fatture = response.json()
        assert len(fatture) > 0, "No fatture found for testing"
        
        return fatture[0]["id"]
    
    def test_export_pdf(self, api_client, test_fattura_id):
        """Test PDF export endpoint returns valid PDF"""
        response = api_client.get(f"{BASE_URL}/api/fatture/{test_fattura_id}/export/pdf")
        
        # Check status code
        assert response.status_code == 200, f"PDF export failed: {response.status_code}"
        
        # Check content type
        content_type = response.headers.get("Content-Type", "")
        assert "application/pdf" in content_type, f"Expected PDF content-type, got: {content_type}"
        
        # Check content disposition header
        content_disp = response.headers.get("Content-Disposition", "")
        assert "attachment" in content_disp or "filename" in content_disp.lower(), "Missing download header"
        
        # Check content starts with PDF signature
        assert response.content[:4] == b'%PDF', "Response is not a valid PDF file"
    
    def test_export_excel(self, api_client, test_fattura_id):
        """Test Excel export endpoint returns valid XLSX"""
        response = api_client.get(f"{BASE_URL}/api/fatture/{test_fattura_id}/export/excel")
        
        # Check status code
        assert response.status_code == 200, f"Excel export failed: {response.status_code}"
        
        # Check content type
        content_type = response.headers.get("Content-Type", "")
        assert "spreadsheet" in content_type or "excel" in content_type.lower() or "application/vnd" in content_type, \
            f"Expected Excel content-type, got: {content_type}"
        
        # Check content starts with XLSX signature (PK zip header)
        assert response.content[:2] == b'PK', "Response is not a valid XLSX file"
    
    def test_export_pdf_invalid_id(self, api_client):
        """Test PDF export with invalid fattura ID returns 404"""
        response = api_client.get(f"{BASE_URL}/api/fatture/invalid-uuid-12345/export/pdf")
        assert response.status_code == 404
    
    def test_export_excel_invalid_id(self, api_client):
        """Test Excel export with invalid fattura ID returns 404"""
        response = api_client.get(f"{BASE_URL}/api/fatture/invalid-uuid-12345/export/excel")
        assert response.status_code == 404


class TestFatturaPreview:
    """Test fattura view/preview functionality"""
    
    @pytest.fixture(scope="class")
    def auth_token(self):
        response = requests.post(f"{BASE_URL}/api/auth/login", json=DIRIGENTE_CREDS)
        return response.json()["access_token"]
    
    @pytest.fixture(scope="class")
    def api_client(self, auth_token):
        session = requests.Session()
        session.headers.update({
            "Content-Type": "application/json",
            "Authorization": f"Bearer {auth_token}"
        })
        return session
    
    def test_get_fattura_details(self, api_client):
        """Test getting single fattura with all details for preview"""
        # Get list of fatture first
        list_response = api_client.get(f"{BASE_URL}/api/fatture")
        assert list_response.status_code == 200
        
        fatture = list_response.json()
        if len(fatture) == 0:
            pytest.skip("No fatture available for testing")
        
        fattura_id = fatture[0]["id"]
        
        # Get single fattura details
        response = api_client.get(f"{BASE_URL}/api/fatture/{fattura_id}")
        assert response.status_code == 200
        
        data = response.json()
        
        # Verify all required fields for preview are present
        required_fields = ["id", "number", "client_name", "items", "subtotal", "tax_rate", "tax_amount", "total", "status"]
        for field in required_fields:
            assert field in data, f"Missing required field '{field}' for preview"
        
        # Verify items structure
        assert isinstance(data["items"], list), "items should be a list"
        if len(data["items"]) > 0:
            item = data["items"][0]
            assert "description" in item, "Item missing 'description'"
            assert "quantity" in item, "Item missing 'quantity'"
            assert "unit_price" in item, "Item missing 'unit_price'"


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
