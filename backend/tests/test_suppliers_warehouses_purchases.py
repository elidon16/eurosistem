"""
Test Suite for Suppliers (Fornitori), Warehouses (Magazzini), Purchase Invoices (Fatture Acquisto) and Stock Transfer
Tests CRUD operations and data persistence for new features implemented in iteration 8
"""
import pytest
import requests
import os
from datetime import datetime

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')

# Test data prefix for cleanup
TEST_PREFIX = "TEST_"


class TestAuth:
    """Authentication for subsequent tests"""
    
    @pytest.fixture(scope="class")
    def auth_token(self):
        """Login as dirigente and get token"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "dirigente",
            "password": "dirigente123"
        })
        assert response.status_code == 200, f"Login failed: {response.text}"
        return response.json()["access_token"]
    
    @pytest.fixture(scope="class")
    def headers(self, auth_token):
        """Auth headers for API calls"""
        return {
            "Authorization": f"Bearer {auth_token}",
            "Content-Type": "application/json"
        }


class TestFornitori(TestAuth):
    """Tests for Fornitori (Suppliers) CRUD operations"""
    
    created_fornitore_id = None
    
    def test_create_fornitore(self, headers):
        """Create a new supplier and verify response"""
        data = {
            "name": f"{TEST_PREFIX}Fornitore Test SRL",
            "nipt": "L98765432A",
            "address": "Via Test 123",
            "city": "Tirana",
            "country": "Albania",
            "phone": "+355 69 123 4567",
            "email": "test@fornitore.al",
            "contact_person": "Mario Rossi",
            "notes": "Fornitore di test"
        }
        response = requests.post(f"{BASE_URL}/api/fornitori", json=data, headers=headers)
        assert response.status_code == 200, f"Create fornitore failed: {response.text}"
        
        result = response.json()
        assert "id" in result, "Response should contain id"
        assert result["name"] == data["name"]
        assert result["nipt"] == data["nipt"]
        assert result["city"] == data["city"]
        
        TestFornitori.created_fornitore_id = result["id"]
        print(f"✓ Created fornitore with ID: {result['id']}")
    
    def test_get_fornitori_list(self, headers):
        """Get all suppliers and verify the created one exists"""
        response = requests.get(f"{BASE_URL}/api/fornitori", headers=headers)
        assert response.status_code == 200
        
        fornitori = response.json()
        assert isinstance(fornitori, list)
        
        # Find our test fornitore
        test_fornitori = [f for f in fornitori if f["name"].startswith(TEST_PREFIX)]
        assert len(test_fornitori) > 0, "Test fornitore should be in list"
        print(f"✓ Found {len(test_fornitori)} test fornitori in list of {len(fornitori)} total")
    
    def test_get_single_fornitore(self, headers):
        """Get single supplier by ID and verify data persistence"""
        assert TestFornitori.created_fornitore_id, "Fornitore ID not set"
        
        response = requests.get(
            f"{BASE_URL}/api/fornitori/{TestFornitori.created_fornitore_id}",
            headers=headers
        )
        assert response.status_code == 200
        
        fornitore = response.json()
        assert fornitore["id"] == TestFornitori.created_fornitore_id
        assert fornitore["name"] == f"{TEST_PREFIX}Fornitore Test SRL"
        assert fornitore["nipt"] == "L98765432A"
        print(f"✓ Retrieved fornitore: {fornitore['name']}")
    
    def test_update_fornitore(self, headers):
        """Update supplier and verify changes persisted"""
        assert TestFornitori.created_fornitore_id, "Fornitore ID not set"
        
        update_data = {
            "name": f"{TEST_PREFIX}Fornitore Test SRL Updated",
            "nipt": "L98765432A",
            "address": "Via Test 456 - Aggiornato",
            "city": "Shkoder",
            "country": "Albania",
            "phone": "+355 69 999 9999",
            "email": "updated@fornitore.al",
            "contact_person": "Luigi Verdi",
            "notes": "Note aggiornate"
        }
        
        response = requests.put(
            f"{BASE_URL}/api/fornitori/{TestFornitori.created_fornitore_id}",
            json=update_data,
            headers=headers
        )
        assert response.status_code == 200, f"Update failed: {response.text}"
        
        # Verify update with GET
        get_response = requests.get(
            f"{BASE_URL}/api/fornitori/{TestFornitori.created_fornitore_id}",
            headers=headers
        )
        updated = get_response.json()
        assert updated["city"] == "Shkoder", "City should be updated"
        assert "Aggiornato" in updated["address"], "Address should be updated"
        print(f"✓ Updated fornitore: city={updated['city']}, address={updated['address']}")
    
    def test_delete_fornitore(self, headers):
        """Delete supplier and verify removal"""
        assert TestFornitori.created_fornitore_id, "Fornitore ID not set"
        
        response = requests.delete(
            f"{BASE_URL}/api/fornitori/{TestFornitori.created_fornitore_id}",
            headers=headers
        )
        assert response.status_code == 200
        
        # Verify deletion
        get_response = requests.get(
            f"{BASE_URL}/api/fornitori/{TestFornitori.created_fornitore_id}",
            headers=headers
        )
        assert get_response.status_code == 404, "Fornitore should be deleted"
        print("✓ Fornitore deleted and verified")


class TestMagazzini(TestAuth):
    """Tests for Magazzini (Warehouses) CRUD operations"""
    
    created_magazzino_id = None
    
    def test_create_magazzino(self, headers):
        """Create a new warehouse with responsabili"""
        # First get a user ID to use as responsabile
        users_response = requests.get(f"{BASE_URL}/api/users", headers=headers)
        users = users_response.json()
        responsabile_ids = [u["id"] for u in users[:2]] if len(users) >= 2 else []
        
        data = {
            "name": f"{TEST_PREFIX}Magazzino Centrale",
            "address": "Via Deposito 10",
            "city": "Tirana",
            "responsabili_ids": responsabile_ids,
            "notes": "Magazzino principale di test"
        }
        
        response = requests.post(f"{BASE_URL}/api/magazzini", json=data, headers=headers)
        assert response.status_code == 200, f"Create magazzino failed: {response.text}"
        
        result = response.json()
        assert "id" in result
        assert result["name"] == data["name"]
        assert result["city"] == data["city"]
        
        TestMagazzini.created_magazzino_id = result["id"]
        print(f"✓ Created magazzino with ID: {result['id']}")
        
        # Verify responsabili names were populated
        if responsabile_ids:
            assert "responsabili_names" in result
            print(f"  Responsabili: {result.get('responsabili_names', [])}")
    
    def test_get_magazzini_list(self, headers):
        """Get all warehouses"""
        response = requests.get(f"{BASE_URL}/api/magazzini", headers=headers)
        assert response.status_code == 200
        
        magazzini = response.json()
        assert isinstance(magazzini, list)
        
        test_magazzini = [m for m in magazzini if m["name"].startswith(TEST_PREFIX)]
        assert len(test_magazzini) > 0, "Test magazzino should be in list"
        print(f"✓ Found {len(test_magazzini)} test magazzini in list of {len(magazzini)} total")
    
    def test_get_single_magazzino_with_stock(self, headers):
        """Get single warehouse and verify stock array is included"""
        assert TestMagazzini.created_magazzino_id, "Magazzino ID not set"
        
        response = requests.get(
            f"{BASE_URL}/api/magazzini/{TestMagazzini.created_magazzino_id}",
            headers=headers
        )
        assert response.status_code == 200
        
        magazzino = response.json()
        assert magazzino["id"] == TestMagazzini.created_magazzino_id
        assert "stock" in magazzino, "Magazzino should include stock array"
        assert isinstance(magazzino["stock"], list)
        print(f"✓ Retrieved magazzino with stock: {len(magazzino['stock'])} items")
    
    def test_update_magazzino(self, headers):
        """Update warehouse and verify changes"""
        assert TestMagazzini.created_magazzino_id, "Magazzino ID not set"
        
        update_data = {
            "name": f"{TEST_PREFIX}Magazzino Centrale Updated",
            "address": "Via Deposito 20 - Nuovo",
            "city": "Durres",
            "responsabili_ids": [],
            "notes": "Note aggiornate"
        }
        
        response = requests.put(
            f"{BASE_URL}/api/magazzini/{TestMagazzini.created_magazzino_id}",
            json=update_data,
            headers=headers
        )
        assert response.status_code == 200
        
        # Verify update
        get_response = requests.get(
            f"{BASE_URL}/api/magazzini/{TestMagazzini.created_magazzino_id}",
            headers=headers
        )
        updated = get_response.json()
        assert updated["city"] == "Durres"
        print(f"✓ Updated magazzino: city={updated['city']}")


class TestFattureAcquisto(TestAuth):
    """Tests for Purchase Invoices (Fatture Acquisto) CRUD operations"""
    
    created_fornitore_id = None
    created_magazzino_id = None
    created_cantiere_id = None
    created_fattura_id = None
    
    @pytest.fixture(autouse=True, scope="class")
    def setup_test_data(self, headers):
        """Create required fornitore, magazzino and cantiere for testing"""
        # Create fornitore
        fornitore_data = {
            "name": f"{TEST_PREFIX}Fornitore per Fatture",
            "nipt": "L11223344A",
            "city": "Tirana",
            "country": "Albania"
        }
        fornitore_res = requests.post(f"{BASE_URL}/api/fornitori", json=fornitore_data, headers=headers)
        if fornitore_res.status_code == 200:
            TestFattureAcquisto.created_fornitore_id = fornitore_res.json()["id"]
        
        # Create magazzino
        magazzino_data = {
            "name": f"{TEST_PREFIX}Magazzino per Fatture",
            "city": "Tirana",
            "responsabili_ids": []
        }
        magazzino_res = requests.post(f"{BASE_URL}/api/magazzini", json=magazzino_data, headers=headers)
        if magazzino_res.status_code == 200:
            TestFattureAcquisto.created_magazzino_id = magazzino_res.json()["id"]
        
        # Get existing cantiere or use one from the list
        cantieri_res = requests.get(f"{BASE_URL}/api/cantieri", headers=headers)
        if cantieri_res.status_code == 200 and cantieri_res.json():
            TestFattureAcquisto.created_cantiere_id = cantieri_res.json()[0]["id"]
        
        yield
        
        # Cleanup after tests
        if TestFattureAcquisto.created_fornitore_id:
            requests.delete(f"{BASE_URL}/api/fornitori/{TestFattureAcquisto.created_fornitore_id}", headers=headers)
        if TestFattureAcquisto.created_magazzino_id:
            requests.delete(f"{BASE_URL}/api/magazzini/{TestFattureAcquisto.created_magazzino_id}", headers=headers)
    
    def test_create_fattura_acquisto_to_cantiere(self, headers):
        """Create purchase invoice with items destined to cantiere"""
        if not TestFattureAcquisto.created_fornitore_id or not TestFattureAcquisto.created_cantiere_id:
            pytest.skip("Missing fornitore or cantiere for test")
        
        data = {
            "fornitore_id": TestFattureAcquisto.created_fornitore_id,
            "invoice_number": f"{TEST_PREFIX}FA-001",
            "invoice_date": datetime.now().strftime("%Y-%m-%d"),
            "due_date": datetime.now().strftime("%Y-%m-%d"),
            "currency": "EUR",
            "notes": "Fattura di test",
            "items": [
                {
                    "description": f"{TEST_PREFIX}Cavo elettrico 3x2.5",
                    "quantity": 100,
                    "unit_price": 1.50,
                    "unit": "mt",
                    "destination_type": "cantiere",
                    "destination_id": TestFattureAcquisto.created_cantiere_id
                }
            ]
        }
        
        response = requests.post(f"{BASE_URL}/api/fatture-acquisto", json=data, headers=headers)
        assert response.status_code == 200, f"Create fattura failed: {response.text}"
        
        result = response.json()
        assert "id" in result
        assert result["fornitore_id"] == data["fornitore_id"]
        assert result["status"] == "pending"
        assert result["subtotal"] == 150.0  # 100 * 1.50
        
        TestFattureAcquisto.created_fattura_id = result["id"]
        print(f"✓ Created fattura acquisto with ID: {result['id']}, subtotal: {result['subtotal']}")
    
    def test_create_fattura_acquisto_to_magazzino(self, headers):
        """Create purchase invoice with items destined to magazzino (should update stock)"""
        if not TestFattureAcquisto.created_fornitore_id or not TestFattureAcquisto.created_magazzino_id:
            pytest.skip("Missing fornitore or magazzino for test")
        
        data = {
            "fornitore_id": TestFattureAcquisto.created_fornitore_id,
            "invoice_number": f"{TEST_PREFIX}FA-002",
            "invoice_date": datetime.now().strftime("%Y-%m-%d"),
            "currency": "EUR",
            "items": [
                {
                    "description": f"{TEST_PREFIX}Interruttore 16A",
                    "quantity": 50,
                    "unit_price": 8.00,
                    "unit": "pz",
                    "destination_type": "magazzino",
                    "destination_id": TestFattureAcquisto.created_magazzino_id
                }
            ]
        }
        
        response = requests.post(f"{BASE_URL}/api/fatture-acquisto", json=data, headers=headers)
        assert response.status_code == 200, f"Create fattura failed: {response.text}"
        
        result = response.json()
        assert result["subtotal"] == 400.0  # 50 * 8.00
        print(f"✓ Created fattura to magazzino with subtotal: {result['subtotal']}")
        
        # Verify stock was updated
        stock_response = requests.get(
            f"{BASE_URL}/api/magazzini/{TestFattureAcquisto.created_magazzino_id}",
            headers=headers
        )
        magazzino = stock_response.json()
        stock = magazzino.get("stock", [])
        test_stock = [s for s in stock if TEST_PREFIX in s.get("description", "")]
        assert len(test_stock) > 0, "Stock should have been updated"
        print(f"✓ Stock updated with {len(test_stock)} items")
    
    def test_get_fatture_acquisto_list(self, headers):
        """Get all purchase invoices"""
        response = requests.get(f"{BASE_URL}/api/fatture-acquisto", headers=headers)
        assert response.status_code == 200
        
        fatture = response.json()
        assert isinstance(fatture, list)
        print(f"✓ Found {len(fatture)} fatture acquisto")
    
    def test_get_single_fattura_acquisto(self, headers):
        """Get single purchase invoice with details"""
        if not TestFattureAcquisto.created_fattura_id:
            pytest.skip("No fattura created")
        
        response = requests.get(
            f"{BASE_URL}/api/fatture-acquisto/{TestFattureAcquisto.created_fattura_id}",
            headers=headers
        )
        assert response.status_code == 200
        
        fattura = response.json()
        assert "fornitore" in fattura, "Should include fornitore details"
        assert "items" in fattura
        
        # Verify destination names are populated
        for item in fattura["items"]:
            assert "destination_name" in item, "Items should have destination names"
        print(f"✓ Retrieved fattura with {len(fattura['items'])} items")
    
    def test_update_fattura_status_to_paid(self, headers):
        """Change invoice status from pending to paid"""
        if not TestFattureAcquisto.created_fattura_id:
            pytest.skip("No fattura created")
        
        response = requests.put(
            f"{BASE_URL}/api/fatture-acquisto/{TestFattureAcquisto.created_fattura_id}/status?status=paid",
            headers=headers
        )
        assert response.status_code == 200
        
        # Verify status change
        get_response = requests.get(
            f"{BASE_URL}/api/fatture-acquisto/{TestFattureAcquisto.created_fattura_id}",
            headers=headers
        )
        fattura = get_response.json()
        assert fattura["status"] == "paid"
        print("✓ Fattura status updated to 'paid'")


class TestStockTransfer(TestAuth):
    """Tests for Stock Transfer functionality"""
    
    source_magazzino_id = None
    dest_magazzino_id = None
    dest_cantiere_id = None
    fornitore_id = None
    
    @pytest.fixture(autouse=True, scope="class")
    def setup_stock_data(self, headers):
        """Setup warehouses with stock for transfer testing"""
        # Create fornitore
        fornitore_res = requests.post(f"{BASE_URL}/api/fornitori", json={
            "name": f"{TEST_PREFIX}Fornitore Stock Transfer",
            "city": "Tirana",
            "country": "Albania"
        }, headers=headers)
        if fornitore_res.status_code == 200:
            TestStockTransfer.fornitore_id = fornitore_res.json()["id"]
        
        # Create source magazzino
        source_res = requests.post(f"{BASE_URL}/api/magazzini", json={
            "name": f"{TEST_PREFIX}Magazzino Sorgente",
            "city": "Tirana",
            "responsabili_ids": []
        }, headers=headers)
        if source_res.status_code == 200:
            TestStockTransfer.source_magazzino_id = source_res.json()["id"]
        
        # Create destination magazzino
        dest_res = requests.post(f"{BASE_URL}/api/magazzini", json={
            "name": f"{TEST_PREFIX}Magazzino Destinazione",
            "city": "Durres",
            "responsabili_ids": []
        }, headers=headers)
        if dest_res.status_code == 200:
            TestStockTransfer.dest_magazzino_id = dest_res.json()["id"]
        
        # Get cantiere for destination
        cantieri_res = requests.get(f"{BASE_URL}/api/cantieri", headers=headers)
        if cantieri_res.status_code == 200 and cantieri_res.json():
            TestStockTransfer.dest_cantiere_id = cantieri_res.json()[0]["id"]
        
        # Add stock via purchase invoice
        if TestStockTransfer.fornitore_id and TestStockTransfer.source_magazzino_id:
            requests.post(f"{BASE_URL}/api/fatture-acquisto", json={
                "fornitore_id": TestStockTransfer.fornitore_id,
                "invoice_number": f"{TEST_PREFIX}FA-STOCK",
                "currency": "EUR",
                "items": [
                    {
                        "description": f"{TEST_PREFIX}Materiale Trasferibile",
                        "quantity": 100,
                        "unit_price": 10.00,
                        "unit": "pz",
                        "destination_type": "magazzino",
                        "destination_id": TestStockTransfer.source_magazzino_id
                    }
                ]
            }, headers=headers)
        
        yield
        
        # Cleanup
        if TestStockTransfer.fornitore_id:
            requests.delete(f"{BASE_URL}/api/fornitori/{TestStockTransfer.fornitore_id}", headers=headers)
        if TestStockTransfer.source_magazzino_id:
            # First clean stock
            stock_res = requests.get(f"{BASE_URL}/api/magazzini/{TestStockTransfer.source_magazzino_id}", headers=headers)
            if stock_res.status_code == 200:
                pass  # Stock cleanup would require direct DB access
        if TestStockTransfer.dest_magazzino_id:
            requests.delete(f"{BASE_URL}/api/magazzini/{TestStockTransfer.dest_magazzino_id}", headers=headers)
    
    def test_transfer_stock_to_cantiere(self, headers):
        """Transfer stock from magazzino to cantiere"""
        if not TestStockTransfer.source_magazzino_id or not TestStockTransfer.dest_cantiere_id:
            pytest.skip("Missing source magazzino or destination cantiere")
        
        transfer_data = {
            "item_description": f"{TEST_PREFIX}Materiale Trasferibile",
            "quantity": 10,
            "unit": "pz",
            "unit_price": 10.00,
            "source_type": "magazzino",
            "source_id": TestStockTransfer.source_magazzino_id,
            "destination_type": "cantiere",
            "destination_id": TestStockTransfer.dest_cantiere_id
        }
        
        response = requests.post(f"{BASE_URL}/api/stock/transfer", json=transfer_data, headers=headers)
        assert response.status_code == 200, f"Transfer failed: {response.text}"
        
        result = response.json()
        assert "message" in result
        print(f"✓ Transferred 10 units to cantiere: {result['message']}")
        
        # Verify source stock reduced
        source_res = requests.get(
            f"{BASE_URL}/api/magazzini/{TestStockTransfer.source_magazzino_id}",
            headers=headers
        )
        source_magazzino = source_res.json()
        source_stock = [s for s in source_magazzino.get("stock", []) 
                       if s["description"] == f"{TEST_PREFIX}Materiale Trasferibile"]
        if source_stock:
            assert source_stock[0]["quantity"] == 90, "Source should have 90 units remaining"
            print(f"✓ Source magazzino stock reduced to {source_stock[0]['quantity']} units")
    
    def test_transfer_stock_to_magazzino(self, headers):
        """Transfer stock from one magazzino to another"""
        if not TestStockTransfer.source_magazzino_id or not TestStockTransfer.dest_magazzino_id:
            pytest.skip("Missing source or destination magazzino")
        
        transfer_data = {
            "item_description": f"{TEST_PREFIX}Materiale Trasferibile",
            "quantity": 20,
            "unit": "pz",
            "unit_price": 10.00,
            "source_type": "magazzino",
            "source_id": TestStockTransfer.source_magazzino_id,
            "destination_type": "magazzino",
            "destination_id": TestStockTransfer.dest_magazzino_id
        }
        
        response = requests.post(f"{BASE_URL}/api/stock/transfer", json=transfer_data, headers=headers)
        assert response.status_code == 200, f"Transfer failed: {response.text}"
        
        print("✓ Transferred 20 units to destination magazzino")
        
        # Verify destination stock increased
        dest_res = requests.get(
            f"{BASE_URL}/api/magazzini/{TestStockTransfer.dest_magazzino_id}",
            headers=headers
        )
        dest_magazzino = dest_res.json()
        dest_stock = [s for s in dest_magazzino.get("stock", []) 
                     if s["description"] == f"{TEST_PREFIX}Materiale Trasferibile"]
        assert len(dest_stock) > 0, "Destination should have stock"
        print(f"✓ Destination magazzino now has {dest_stock[0]['quantity']} units")
    
    def test_transfer_insufficient_quantity(self, headers):
        """Try to transfer more than available should fail"""
        if not TestStockTransfer.source_magazzino_id or not TestStockTransfer.dest_cantiere_id:
            pytest.skip("Missing source magazzino or destination cantiere")
        
        transfer_data = {
            "item_description": f"{TEST_PREFIX}Materiale Trasferibile",
            "quantity": 9999,  # More than available
            "unit": "pz",
            "unit_price": 10.00,
            "source_type": "magazzino",
            "source_id": TestStockTransfer.source_magazzino_id,
            "destination_type": "cantiere",
            "destination_id": TestStockTransfer.dest_cantiere_id
        }
        
        response = requests.post(f"{BASE_URL}/api/stock/transfer", json=transfer_data, headers=headers)
        assert response.status_code == 400, "Should fail with insufficient quantity"
        print("✓ Transfer with insufficient quantity correctly rejected")


class TestCleanup(TestAuth):
    """Cleanup test data after all tests"""
    
    def test_cleanup_test_fornitori(self, headers):
        """Delete all test fornitori"""
        response = requests.get(f"{BASE_URL}/api/fornitori", headers=headers)
        if response.status_code == 200:
            fornitori = response.json()
            test_fornitori = [f for f in fornitori if f["name"].startswith(TEST_PREFIX)]
            for f in test_fornitori:
                requests.delete(f"{BASE_URL}/api/fornitori/{f['id']}", headers=headers)
            print(f"✓ Cleaned up {len(test_fornitori)} test fornitori")
    
    def test_cleanup_test_fatture(self, headers):
        """Delete all test fatture acquisto"""
        response = requests.get(f"{BASE_URL}/api/fatture-acquisto", headers=headers)
        if response.status_code == 200:
            fatture = response.json()
            test_fatture = [f for f in fatture if f.get("invoice_number", "").startswith(TEST_PREFIX)]
            for f in test_fatture:
                requests.delete(f"{BASE_URL}/api/fatture-acquisto/{f['id']}", headers=headers)
            print(f"✓ Cleaned up {len(test_fatture)} test fatture acquisto")


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
