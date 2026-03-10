"""
Backend API tests for EURO SISTEM v3.0 features
Tests: Branding, Company settings, Invoice export, Exchange rate, Notifications, Klering status
"""
import pytest
import requests
import os

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', 'https://obra-manager-30.preview.emergentagent.com').rstrip('/')


class TestAuthentication:
    """Test authentication for Dirigente and Finanze roles"""
    
    def test_login_dirigente(self):
        """Login as dirigente - should succeed"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "dirigente",
            "password": "dirigente123"
        })
        assert response.status_code == 200
        data = response.json()
        assert "access_token" in data
        assert data["user"]["role"] == "dirigente"
        print(f"✓ Dirigente login successful - role: {data['user']['role']}")
    
    def test_login_finanze(self):
        """Login as finanze - should succeed"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "finanze",
            "password": "finanze123"
        })
        assert response.status_code == 200
        data = response.json()
        assert "access_token" in data
        assert data["user"]["role"] == "finanze"
        print(f"✓ Finanze login successful - role: {data['user']['role']}")


class TestCompanyConfig:
    """Test company configuration endpoints - EURO SISTEM data"""
    
    def test_get_company_config_default(self):
        """Get company config - should return EURO SISTEM defaults"""
        response = requests.get(f"{BASE_URL}/api/config/company")
        assert response.status_code == 200
        data = response.json()
        
        # Verify EURO SISTEM company data
        assert data["name"] == "EURO SISTEM SHPK"
        assert data["nipt"] == "L37315001F"
        assert "Rruga Edith Durham" in data["address"]
        assert data["email"] == "info@eurosistem.al"
        assert data["default_iva"] == 20
        assert data["default_currency"] == "EUR"
        print(f"✓ Company config: {data['name']} - NIPT: {data['nipt']}")
    
    def test_update_company_config_dirigente(self):
        """Dirigente should be able to update company config"""
        # Login as dirigente
        login_response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "dirigente",
            "password": "dirigente123"
        })
        token = login_response.json()["access_token"]
        
        # Update company config
        response = requests.post(
            f"{BASE_URL}/api/config/company",
            headers={"Authorization": f"Bearer {token}"},
            json={
                "name": "EURO SISTEM SHPK",
                "nipt": "L37315001F",
                "address": "Rruga Edith Durham, Shkoder 4001, Albania",
                "email": "info@eurosistem.al",
                "phone": "+355123456",
                "default_iva": 20,
                "default_currency": "EUR"
            }
        )
        assert response.status_code == 200
        print("✓ Dirigente can update company config")


class TestExchangeRate:
    """Test EUR/ALL exchange rate functionality"""
    
    def test_get_exchange_rate(self):
        """Get current exchange rate"""
        response = requests.get(f"{BASE_URL}/api/config/exchange-rate")
        assert response.status_code == 200
        data = response.json()
        assert "rate" in data
        assert data["rate"] > 0  # Rate should be positive
        print(f"✓ Exchange rate: 1€ = {data['rate']} Lek")
    
    def test_update_exchange_rate_from_api(self):
        """Update exchange rate from external API - requires auth"""
        # Login as dirigente
        login_response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "dirigente",
            "password": "dirigente123"
        })
        token = login_response.json()["access_token"]
        
        response = requests.post(
            f"{BASE_URL}/api/config/exchange-rate/update",
            headers={"Authorization": f"Bearer {token}"}
        )
        assert response.status_code == 200
        data = response.json()
        assert "rate" in data
        assert "message" in data
        print(f"✓ Exchange rate updated: 1€ = {data['rate']} Lek (source: {data.get('source', 'N/A')})")
    
    def test_set_manual_exchange_rate(self):
        """Set exchange rate manually"""
        # Login as finanze
        login_response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "finanze",
            "password": "finanze123"
        })
        token = login_response.json()["access_token"]
        
        response = requests.post(
            f"{BASE_URL}/api/config/exchange-rate",
            headers={"Authorization": f"Bearer {token}"},
            json={"rate": 100.0}
        )
        assert response.status_code == 200
        print("✓ Manual exchange rate set successfully")


class TestInvoiceExport:
    """Test PDF and Excel invoice export functionality"""
    
    @pytest.fixture
    def auth_token(self):
        """Get auth token for dirigente"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "dirigente",
            "password": "dirigente123"
        })
        return response.json()["access_token"]
    
    @pytest.fixture
    def invoice_id(self, auth_token):
        """Get first invoice ID from list"""
        response = requests.get(
            f"{BASE_URL}/api/fatture",
            headers={"Authorization": f"Bearer {auth_token}"}
        )
        if response.status_code == 200 and response.json():
            return response.json()[0]["id"]
        return None
    
    def test_list_invoices(self, auth_token):
        """List invoices - should return array"""
        response = requests.get(
            f"{BASE_URL}/api/fatture",
            headers={"Authorization": f"Bearer {auth_token}"}
        )
        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, list)
        print(f"✓ Found {len(data)} invoices")
    
    def test_export_pdf(self, auth_token, invoice_id):
        """Export invoice as PDF"""
        if not invoice_id:
            pytest.skip("No invoices available")
        
        response = requests.get(
            f"{BASE_URL}/api/fatture/{invoice_id}/export/pdf",
            headers={"Authorization": f"Bearer {auth_token}"}
        )
        assert response.status_code == 200
        assert "application/pdf" in response.headers.get("content-type", "")
        print(f"✓ PDF export successful for invoice {invoice_id}")
    
    def test_export_excel(self, auth_token, invoice_id):
        """Export invoice as Excel"""
        if not invoice_id:
            pytest.skip("No invoices available")
        
        response = requests.get(
            f"{BASE_URL}/api/fatture/{invoice_id}/export/excel",
            headers={"Authorization": f"Bearer {auth_token}"}
        )
        assert response.status_code == 200
        assert "spreadsheet" in response.headers.get("content-type", "")
        print(f"✓ Excel export successful for invoice {invoice_id}")


class TestNotifications:
    """Test notifications system"""
    
    @pytest.fixture
    def auth_token(self):
        """Get auth token"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "dirigente",
            "password": "dirigente123"
        })
        return response.json()["access_token"]
    
    def test_get_notifications(self, auth_token):
        """Get notifications list"""
        response = requests.get(
            f"{BASE_URL}/api/notifications",
            headers={"Authorization": f"Bearer {auth_token}"}
        )
        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, list)
        print(f"✓ Notifications endpoint working - found {len(data)} notifications")
    
    def test_mark_all_read(self, auth_token):
        """Mark all notifications as read"""
        response = requests.post(
            f"{BASE_URL}/api/notifications/read-all",
            headers={"Authorization": f"Bearer {auth_token}"}
        )
        assert response.status_code == 200
        print("✓ Mark all notifications as read - successful")


class TestInvoiceStatus:
    """Test invoice status including Klering"""
    
    @pytest.fixture
    def auth_token(self):
        """Get auth token for dirigente"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "dirigente",
            "password": "dirigente123"
        })
        return response.json()["access_token"]
    
    def test_invoice_status_filter_klering(self, auth_token):
        """Test filtering invoices by klering status"""
        response = requests.get(
            f"{BASE_URL}/api/fatture?status=klering",
            headers={"Authorization": f"Bearer {auth_token}"}
        )
        assert response.status_code == 200
        print("✓ Klering status filter endpoint works")
    
    def test_update_invoice_to_klering(self, auth_token):
        """Test updating invoice status to klering (dirigente only)"""
        # Get first invoice
        list_response = requests.get(
            f"{BASE_URL}/api/fatture",
            headers={"Authorization": f"Bearer {auth_token}"}
        )
        if list_response.status_code != 200 or not list_response.json():
            pytest.skip("No invoices available")
        
        invoice_id = list_response.json()[0]["id"]
        original_status = list_response.json()[0]["status"]
        
        # Try to update to klering (only works on sent invoices)
        response = requests.put(
            f"{BASE_URL}/api/fatture/{invoice_id}/status?status=klering",
            headers={"Authorization": f"Bearer {auth_token}"}
        )
        # Should succeed since we're dirigente
        assert response.status_code == 200
        print(f"✓ Klering status update endpoint works for dirigente")
        
        # Restore original status
        requests.put(
            f"{BASE_URL}/api/fatture/{invoice_id}/status?status={original_status}",
            headers={"Authorization": f"Bearer {auth_token}"}
        )


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
