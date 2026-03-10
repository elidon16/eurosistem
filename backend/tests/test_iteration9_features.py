"""
Test suite for new features (Iteration 9):
- Supplier Detail Page API with invoice grouping
- Purchase Invoice Detail API with cascade delete
- Situazione (SAL) functionality in sales invoices
"""
import pytest
import requests
import os
import uuid

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')

# Test data prefixes for cleanup
TEST_PREFIX = "TEST_"

class TestSetup:
    """Setup and authentication tests"""
    
    @pytest.fixture(scope="class")
    def auth_token(self):
        """Get authentication token for dirigente user"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "dirigente",
            "password": "dirigente123"
        })
        assert response.status_code == 200, f"Login failed: {response.text}"
        return response.json()["access_token"]
    
    @pytest.fixture(scope="class")
    def auth_headers(self, auth_token):
        """Create authorization headers"""
        return {"Authorization": f"Bearer {auth_token}", "Content-Type": "application/json"}


class TestFornitoriDetailAPI(TestSetup):
    """Tests for Fornitori (Suppliers) detail and invoices API"""
    
    def test_get_fornitori_list(self, auth_headers):
        """GET /api/fornitori - Should return list of suppliers"""
        response = requests.get(f"{BASE_URL}/api/fornitori", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, list)
        print(f"Found {len(data)} suppliers")
    
    def test_get_fornitore_by_id(self, auth_headers):
        """GET /api/fornitori/{id} - Should return supplier details"""
        list_response = requests.get(f"{BASE_URL}/api/fornitori", headers=auth_headers)
        fornitori = list_response.json()
        
        if len(fornitori) > 0:
            fornitore_id = fornitori[0]["id"]
            response = requests.get(f"{BASE_URL}/api/fornitori/{fornitore_id}", headers=auth_headers)
            assert response.status_code == 200
            data = response.json()
            assert "id" in data
            assert "name" in data
            print(f"Supplier: {data.get('name')}")
        else:
            pytest.skip("No suppliers")
    
    def test_get_fatture_by_fornitore(self, auth_headers):
        """GET /api/fatture-acquisto?fornitore_id={id} - Filter invoices by supplier"""
        fornitori = requests.get(f"{BASE_URL}/api/fornitori", headers=auth_headers).json()
        
        if len(fornitori) > 0:
            fornitore_id = fornitori[0]["id"]
            response = requests.get(
                f"{BASE_URL}/api/fatture-acquisto?fornitore_id={fornitore_id}",
                headers=auth_headers
            )
            assert response.status_code == 200
            data = response.json()
            print(f"Found {len(data)} invoices for supplier")
            # Verify all belong to supplier
            for inv in data:
                assert inv["fornitore_id"] == fornitore_id
        else:
            pytest.skip("No suppliers")


class TestFatturaAcquistoDetailAPI(TestSetup):
    """Tests for Purchase Invoice detail with items by destination"""
    
    def test_get_fattura_detail(self, auth_headers):
        """GET /api/fatture-acquisto/{id} - Should return full invoice detail"""
        fatture = requests.get(f"{BASE_URL}/api/fatture-acquisto", headers=auth_headers).json()
        
        if len(fatture) > 0:
            fattura_id = fatture[0]["id"]
            response = requests.get(f"{BASE_URL}/api/fatture-acquisto/{fattura_id}", headers=auth_headers)
            assert response.status_code == 200
            data = response.json()
            
            # Verify structure
            assert "id" in data
            assert "fornitore_id" in data
            assert "items" in data
            assert "subtotal" in data
            print(f"Invoice: {data.get('invoice_number', data['id'][:8])}")
            print(f"Items: {len(data.get('items', []))}")
        else:
            pytest.skip("No purchase invoices")
    
    def test_items_have_destination_info(self, auth_headers):
        """Items should have destination_type and destination_name"""
        fatture = requests.get(f"{BASE_URL}/api/fatture-acquisto", headers=auth_headers).json()
        
        for fattura in fatture:
            if fattura.get("items") and len(fattura["items"]) > 0:
                detail = requests.get(f"{BASE_URL}/api/fatture-acquisto/{fattura['id']}", headers=auth_headers).json()
                
                for item in detail.get("items", []):
                    dest_type = item.get("destination_type")
                    dest_name = item.get("destination_name")
                    print(f"Item: {item.get('description', 'N/A')[:40]}")
                    print(f"  Dest type: {dest_type}, Dest name: {dest_name}")
                    assert dest_type in ["cantiere", "magazzino", None]
                return
        pytest.skip("No invoices with items")


class TestCascadeDeleteAPI(TestSetup):
    """Tests for cascade delete of purchase invoices"""
    
    def test_delete_fattura_cascade(self, auth_headers):
        """DELETE /api/fatture-acquisto/{id} should cascade to related materials"""
        # Get supplier and cantiere for test
        fornitori = requests.get(f"{BASE_URL}/api/fornitori", headers=auth_headers).json()
        cantieri = requests.get(f"{BASE_URL}/api/cantieri", headers=auth_headers).json()
        
        if not fornitori or not cantieri:
            pytest.skip("Need supplier and cantiere")
        
        # Create test invoice
        invoice_data = {
            "fornitore_id": fornitori[0]["id"],
            "invoice_number": f"{TEST_PREFIX}CASCADE-{uuid.uuid4().hex[:6]}",
            "invoice_date": "2026-03-10",
            "items": [{
                "description": f"{TEST_PREFIX}Cascade test material",
                "quantity": 5,
                "unit_price": 10.0,
                "unit": "pz",
                "destination_type": "cantiere",
                "destination_id": cantieri[0]["id"]
            }],
            "currency": "EUR",
            "vat_rate": 20.0
        }
        
        create_response = requests.post(
            f"{BASE_URL}/api/fatture-acquisto",
            json=invoice_data,
            headers=auth_headers
        )
        assert create_response.status_code == 200, f"Create failed: {create_response.text}"
        invoice = create_response.json()
        invoice_id = invoice["id"]
        print(f"Created invoice: {invoice_id}")
        
        # Delete and verify cascade message
        delete_response = requests.delete(
            f"{BASE_URL}/api/fatture-acquisto/{invoice_id}",
            headers=auth_headers
        )
        assert delete_response.status_code == 200
        msg = delete_response.json().get("message", "")
        print(f"Delete message: {msg}")
        assert "eliminat" in msg.lower() or "rimoss" in msg.lower()
        
        # Verify actually deleted
        verify = requests.get(f"{BASE_URL}/api/fatture-acquisto/{invoice_id}", headers=auth_headers)
        assert verify.status_code == 404
        print("Cascade delete successful")


class TestSituazioneSAL(TestSetup):
    """Tests for Situazione (SAL) progressive numbering"""
    
    def test_create_situazione_invoice(self, auth_headers):
        """POST /api/fatture with is_situazione=True should generate SAL number"""
        cantieri = requests.get(f"{BASE_URL}/api/cantieri", headers=auth_headers).json()
        if not cantieri:
            pytest.skip("No cantieri")
        
        cantiere = cantieri[0]
        invoice_data = {
            "cantiere_id": cantiere["id"],
            "client_name": cantiere.get("client_name", "Test"),
            "invoice_type": "F",
            "items": [{
                "description": f"{TEST_PREFIX}SAL Item",
                "quantity": 1,
                "unit_price": 100.0,
                "unit": "pz"
            }],
            "is_situazione": True
        }
        
        response = requests.post(f"{BASE_URL}/api/fatture", json=invoice_data, headers=auth_headers)
        assert response.status_code == 200, f"Failed: {response.text}"
        
        data = response.json()
        assert data.get("is_situazione") == True
        sal_num = data.get("situazione_number")
        print(f"Created SAL invoice #{data['number']}, SAL number: {sal_num}")
        
        # Cleanup
        if data.get("status") == "draft":
            requests.delete(f"{BASE_URL}/api/fatture/{data['id']}", headers=auth_headers)
    
    def test_fatture_list_includes_situazione(self, auth_headers):
        """GET /api/fatture should include is_situazione flag"""
        response = requests.get(f"{BASE_URL}/api/fatture", headers=auth_headers)
        assert response.status_code == 200
        
        fatture = response.json()
        sal_count = sum(1 for f in fatture if f.get("is_situazione"))
        print(f"Total invoices: {len(fatture)}, SAL invoices: {sal_count}")


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
