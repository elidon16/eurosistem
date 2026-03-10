"""
Test suite for Cassa (Cash Management) and Permute features
Tests API endpoints for:
- Saldo (balance) retrieval (EUR/LEK cash/bank)
- Movimenti (movements) CRUD
- Permute (barter/exchange) CRUD
- Proprietà (properties) within permute
- Vendita (sale) registration
- Pagamenti (payments) registration
"""

import pytest
import requests
import os
from datetime import datetime

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')

# Test credentials
TEST_USER = {
    "username": "dirigente",
    "password": "dirigente123"
}


@pytest.fixture(scope="module")
def auth_token():
    """Authenticate and get token"""
    response = requests.post(f"{BASE_URL}/api/auth/login", json=TEST_USER)
    if response.status_code != 200:
        pytest.skip("Authentication failed - skipping tests")
    return response.json().get("access_token")


@pytest.fixture(scope="module")
def auth_headers(auth_token):
    """Get auth headers for requests"""
    return {
        "Authorization": f"Bearer {auth_token}",
        "Content-Type": "application/json"
    }


class TestCassaSaldo:
    """Tests for /api/cassa/saldo endpoint - balance retrieval"""
    
    def test_get_saldo_success(self, auth_headers):
        """Test retrieving current cash balance"""
        response = requests.get(f"{BASE_URL}/api/cassa/saldo", headers=auth_headers)
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        
        data = response.json()
        # Validate structure
        assert "EUR" in data, "Response missing EUR key"
        assert "LEK" in data, "Response missing LEK key"
        
        # Validate EUR structure
        assert "contanti" in data["EUR"], "EUR missing contanti"
        assert "banca" in data["EUR"], "EUR missing banca"
        assert "totale" in data["EUR"], "EUR missing totale"
        
        # Validate LEK structure
        assert "contanti" in data["LEK"], "LEK missing contanti"
        assert "banca" in data["LEK"], "LEK missing banca"
        assert "totale" in data["LEK"], "LEK missing totale"
        
        # Validate types
        assert isinstance(data["EUR"]["contanti"], (int, float))
        assert isinstance(data["EUR"]["banca"], (int, float))
        assert isinstance(data["LEK"]["contanti"], (int, float))
        assert isinstance(data["LEK"]["banca"], (int, float))
        
        print(f"✓ Saldo retrieved: EUR={data['EUR']['totale']}, LEK={data['LEK']['totale']}")
    
    def test_get_saldo_unauthorized(self):
        """Test that unauthenticated requests are rejected"""
        response = requests.get(f"{BASE_URL}/api/cassa/saldo")
        assert response.status_code in [401, 403], f"Expected 401/403, got {response.status_code}"


class TestCassaMovimenti:
    """Tests for /api/cassa/movimenti endpoints - cash movements CRUD"""
    
    @pytest.fixture
    def test_movimento_data(self):
        """Sample movimento data for testing"""
        return {
            "tipo": "entrata",
            "importo": 500.00,
            "valuta": "EUR",
            "metodo": "contanti",
            "descrizione": "TEST_Movimento test",
            "data_movimento": datetime.now().strftime("%Y-%m-%d"),
            "notes": "Test entry created by pytest"
        }
    
    def test_create_movimento_entrata_eur_contanti(self, auth_headers, test_movimento_data):
        """Test creating EUR cash income movement"""
        response = requests.post(
            f"{BASE_URL}/api/cassa/movimenti",
            json=test_movimento_data,
            headers=auth_headers
        )
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        
        data = response.json()
        assert "id" in data, "Response missing id"
        assert data["tipo"] == "entrata"
        assert data["importo"] == 500.00
        assert data["valuta"] == "EUR"
        assert data["metodo"] == "contanti"
        
        print(f"✓ Created movimento: {data['id']}")
        
        # Cleanup
        requests.delete(f"{BASE_URL}/api/cassa/movimenti/{data['id']}", headers=auth_headers)
    
    def test_create_movimento_uscita_eur_banca(self, auth_headers):
        """Test creating EUR bank expense movement"""
        movimento_data = {
            "tipo": "uscita",
            "importo": 250.00,
            "valuta": "EUR",
            "metodo": "banca",
            "descrizione": "TEST_Uscita banca test",
            "data_movimento": datetime.now().strftime("%Y-%m-%d")
        }
        
        response = requests.post(
            f"{BASE_URL}/api/cassa/movimenti",
            json=movimento_data,
            headers=auth_headers
        )
        
        assert response.status_code == 200
        data = response.json()
        assert data["tipo"] == "uscita"
        assert data["metodo"] == "banca"
        
        print(f"✓ Created uscita banca: {data['id']}")
        
        # Cleanup
        requests.delete(f"{BASE_URL}/api/cassa/movimenti/{data['id']}", headers=auth_headers)
    
    def test_create_movimento_lek(self, auth_headers):
        """Test creating LEK movement"""
        movimento_data = {
            "tipo": "entrata",
            "importo": 10000.00,
            "valuta": "LEK",
            "metodo": "contanti",
            "descrizione": "TEST_Movimento LEK test",
            "data_movimento": datetime.now().strftime("%Y-%m-%d")
        }
        
        response = requests.post(
            f"{BASE_URL}/api/cassa/movimenti",
            json=movimento_data,
            headers=auth_headers
        )
        
        assert response.status_code == 200
        data = response.json()
        assert data["valuta"] == "LEK"
        
        print(f"✓ Created LEK movimento: {data['id']}")
        
        # Cleanup
        requests.delete(f"{BASE_URL}/api/cassa/movimenti/{data['id']}", headers=auth_headers)
    
    def test_get_movimenti_list(self, auth_headers):
        """Test listing movimenti"""
        response = requests.get(f"{BASE_URL}/api/cassa/movimenti", headers=auth_headers)
        
        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, list)
        
        print(f"✓ Retrieved {len(data)} movimenti")
    
    def test_delete_movimento(self, auth_headers):
        """Test deleting a movimento"""
        # Create first
        movimento_data = {
            "tipo": "entrata",
            "importo": 100.00,
            "valuta": "EUR",
            "metodo": "contanti",
            "descrizione": "TEST_To delete",
            "data_movimento": datetime.now().strftime("%Y-%m-%d")
        }
        create_response = requests.post(
            f"{BASE_URL}/api/cassa/movimenti",
            json=movimento_data,
            headers=auth_headers
        )
        assert create_response.status_code == 200
        movimento_id = create_response.json()["id"]
        
        # Delete
        delete_response = requests.delete(
            f"{BASE_URL}/api/cassa/movimenti/{movimento_id}",
            headers=auth_headers
        )
        
        assert delete_response.status_code == 200
        print(f"✓ Deleted movimento: {movimento_id}")


class TestPermute:
    """Tests for /api/permute endpoints - barter/exchange management"""
    
    @pytest.fixture
    def test_permuta_data(self):
        """Sample permuta data for testing"""
        return {
            "cliente_nome": "TEST_Cliente Permuta",
            "descrizione": "TEST_Permuta di test",
            "valore_totale": 50000.00,
            "proprieta": [
                {
                    "tipo": "proprieta",
                    "descrizione": "Appartamento piano 2",
                    "mq": 80.0,
                    "prezzo_mq": 500.0,
                    "totale": 40000.00,
                    "indirizzo": "Via Roma 123"
                },
                {
                    "tipo": "materiale",
                    "descrizione": "Materiali edili",
                    "totale": 10000.00
                }
            ],
            "notes": "Test permuta created by pytest"
        }
    
    def test_create_permuta(self, auth_headers, test_permuta_data):
        """Test creating a new permuta with properties"""
        response = requests.post(
            f"{BASE_URL}/api/permute",
            json=test_permuta_data,
            headers=auth_headers
        )
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        
        data = response.json()
        assert "id" in data, "Response missing id"
        assert data["cliente_nome"] == "TEST_Cliente Permuta"
        assert data["valore_totale"] == 50000.00
        assert len(data["proprieta"]) == 2
        
        # Validate proprietà structure
        prop1 = data["proprieta"][0]
        assert "id" in prop1, "Proprietà missing id"
        assert prop1["tipo"] == "proprieta"
        assert prop1["mq"] == 80.0
        assert prop1["prezzo_mq"] == 500.0
        assert prop1["venduto"] == False
        
        print(f"✓ Created permuta: {data['id']} with {len(data['proprieta'])} properties")
        
        # Store for cleanup
        permuta_id = data["id"]
        
        # Cleanup
        requests.delete(f"{BASE_URL}/api/permute/{permuta_id}", headers=auth_headers)
    
    def test_get_permute_list(self, auth_headers):
        """Test listing all permute"""
        response = requests.get(f"{BASE_URL}/api/permute", headers=auth_headers)
        
        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, list)
        
        print(f"✓ Retrieved {len(data)} permute")
    
    def test_get_permuta_detail(self, auth_headers, test_permuta_data):
        """Test getting single permuta detail"""
        # Create first
        create_response = requests.post(
            f"{BASE_URL}/api/permute",
            json=test_permuta_data,
            headers=auth_headers
        )
        assert create_response.status_code == 200
        permuta_id = create_response.json()["id"]
        
        # Get detail
        response = requests.get(f"{BASE_URL}/api/permute/{permuta_id}", headers=auth_headers)
        
        assert response.status_code == 200
        data = response.json()
        assert data["id"] == permuta_id
        assert data["cliente_nome"] == "TEST_Cliente Permuta"
        
        print(f"✓ Retrieved permuta detail: {permuta_id}")
        
        # Cleanup
        requests.delete(f"{BASE_URL}/api/permute/{permuta_id}", headers=auth_headers)
    
    def test_delete_permuta(self, auth_headers, test_permuta_data):
        """Test deleting a permuta"""
        # Create first
        create_response = requests.post(
            f"{BASE_URL}/api/permute",
            json=test_permuta_data,
            headers=auth_headers
        )
        assert create_response.status_code == 200
        permuta_id = create_response.json()["id"]
        
        # Delete
        delete_response = requests.delete(
            f"{BASE_URL}/api/permute/{permuta_id}",
            headers=auth_headers
        )
        
        assert delete_response.status_code == 200
        print(f"✓ Deleted permuta: {permuta_id}")


class TestPermutaVendita:
    """Tests for registering property sales within permute"""
    
    def test_register_vendita(self, auth_headers):
        """Test registering a sale for a property"""
        # Create permuta with property
        permuta_data = {
            "cliente_nome": "TEST_Vendita Client",
            "descrizione": "TEST_Permuta for vendita test",
            "valore_totale": 30000.00,
            "proprieta": [
                {
                    "tipo": "proprieta",
                    "descrizione": "Appartamento vendita test",
                    "mq": 60.0,
                    "prezzo_mq": 500.0,
                    "totale": 30000.00
                }
            ]
        }
        
        create_response = requests.post(
            f"{BASE_URL}/api/permute",
            json=permuta_data,
            headers=auth_headers
        )
        assert create_response.status_code == 200
        permuta = create_response.json()
        permuta_id = permuta["id"]
        proprieta_id = permuta["proprieta"][0]["id"]
        
        # Register vendita
        vendita_data = {
            "data_vendita": datetime.now().strftime("%Y-%m-%d"),
            "prezzo_vendita": 35000.00,
            "numero_rate": 3
        }
        
        vendita_response = requests.put(
            f"{BASE_URL}/api/permute/{permuta_id}/proprieta/{proprieta_id}/vendita",
            json=vendita_data,
            headers=auth_headers
        )
        
        assert vendita_response.status_code == 200, f"Expected 200, got {vendita_response.status_code}: {vendita_response.text}"
        
        updated_permuta = vendita_response.json()
        updated_prop = updated_permuta["proprieta"][0]
        
        assert updated_prop["venduto"] == True
        assert updated_prop["prezzo_vendita"] == 35000.00
        assert updated_prop["numero_rate"] == 3
        
        print(f"✓ Registered vendita for property: {proprieta_id}, price: €35000, installments: 3")
        
        # Cleanup
        requests.delete(f"{BASE_URL}/api/permute/{permuta_id}", headers=auth_headers)


class TestPermutaPagamenti:
    """Tests for adding payments to sold properties"""
    
    def test_add_pagamento_contanti(self, auth_headers):
        """Test adding a cash payment to a sold property"""
        # Create permuta, register sale, then add payment
        permuta_data = {
            "cliente_nome": "TEST_Pagamento Client",
            "descrizione": "TEST_Permuta for pagamento test",
            "valore_totale": 20000.00,
            "proprieta": [
                {
                    "tipo": "proprieta",
                    "descrizione": "Appartamento pagamento test",
                    "totale": 20000.00
                }
            ]
        }
        
        # Create permuta
        create_response = requests.post(
            f"{BASE_URL}/api/permute",
            json=permuta_data,
            headers=auth_headers
        )
        assert create_response.status_code == 200
        permuta = create_response.json()
        permuta_id = permuta["id"]
        proprieta_id = permuta["proprieta"][0]["id"]
        
        # Register sale
        vendita_data = {
            "data_vendita": datetime.now().strftime("%Y-%m-%d"),
            "prezzo_vendita": 20000.00,
            "numero_rate": 2
        }
        requests.put(
            f"{BASE_URL}/api/permute/{permuta_id}/proprieta/{proprieta_id}/vendita",
            json=vendita_data,
            headers=auth_headers
        )
        
        # Add payment
        pagamento_data = {
            "data_pagamento": datetime.now().strftime("%Y-%m-%d"),
            "importo": 10000.00,
            "importo_contanti": 10000.00,
            "importo_banca": 0,
            "notes": "First installment - cash"
        }
        
        pagamento_response = requests.post(
            f"{BASE_URL}/api/permute/{permuta_id}/proprieta/{proprieta_id}/pagamenti",
            json=pagamento_data,
            headers=auth_headers
        )
        
        assert pagamento_response.status_code == 200, f"Expected 200, got {pagamento_response.status_code}: {pagamento_response.text}"
        
        updated_permuta = pagamento_response.json()
        updated_prop = updated_permuta["proprieta"][0]
        
        assert len(updated_prop["pagamenti"]) == 1
        assert updated_prop["pagamenti"][0]["importo"] == 10000.00
        assert updated_prop["pagamenti"][0]["importo_contanti"] == 10000.00
        
        print(f"✓ Added cash payment: €10000 to property {proprieta_id}")
        
        # Cleanup
        requests.delete(f"{BASE_URL}/api/permute/{permuta_id}", headers=auth_headers)
    
    def test_add_pagamento_mixed(self, auth_headers):
        """Test adding a mixed (cash + bank) payment"""
        # Create permuta
        permuta_data = {
            "cliente_nome": "TEST_Mixed Payment Client",
            "descrizione": "TEST_Permuta for mixed payment",
            "valore_totale": 15000.00,
            "proprieta": [
                {
                    "tipo": "proprieta",
                    "descrizione": "Appartamento mixed payment",
                    "totale": 15000.00
                }
            ]
        }
        
        create_response = requests.post(
            f"{BASE_URL}/api/permute",
            json=permuta_data,
            headers=auth_headers
        )
        assert create_response.status_code == 200
        permuta = create_response.json()
        permuta_id = permuta["id"]
        proprieta_id = permuta["proprieta"][0]["id"]
        
        # Register sale
        vendita_data = {
            "data_vendita": datetime.now().strftime("%Y-%m-%d"),
            "prezzo_vendita": 15000.00,
            "numero_rate": 1
        }
        requests.put(
            f"{BASE_URL}/api/permute/{permuta_id}/proprieta/{proprieta_id}/vendita",
            json=vendita_data,
            headers=auth_headers
        )
        
        # Add mixed payment (cash + bank)
        pagamento_data = {
            "data_pagamento": datetime.now().strftime("%Y-%m-%d"),
            "importo": 15000.00,
            "importo_contanti": 5000.00,
            "importo_banca": 10000.00,
            "notes": "Full payment - mixed"
        }
        
        pagamento_response = requests.post(
            f"{BASE_URL}/api/permute/{permuta_id}/proprieta/{proprieta_id}/pagamenti",
            json=pagamento_data,
            headers=auth_headers
        )
        
        assert pagamento_response.status_code == 200
        
        updated_permuta = pagamento_response.json()
        pagamento = updated_permuta["proprieta"][0]["pagamenti"][0]
        
        assert pagamento["importo_contanti"] == 5000.00
        assert pagamento["importo_banca"] == 10000.00
        
        print(f"✓ Added mixed payment: €5000 cash + €10000 bank")
        
        # Cleanup
        requests.delete(f"{BASE_URL}/api/permute/{permuta_id}", headers=auth_headers)


class TestInvoicePaymentMethod:
    """Tests for payment_method field in invoices"""
    
    def test_invoice_has_payment_method_field(self, auth_headers):
        """Test that invoices support payment_method field"""
        # Get cantieri first
        cantieri_response = requests.get(f"{BASE_URL}/api/cantieri", headers=auth_headers)
        if cantieri_response.status_code != 200 or not cantieri_response.json():
            pytest.skip("No cantieri available for testing")
        
        cantiere_id = cantieri_response.json()[0]["id"]
        
        # Create invoice with payment_method
        invoice_data = {
            "cantiere_id": cantiere_id,
            "client_name": "TEST_Payment Method Client",
            "invoice_type": "F",
            "items": [
                {
                    "description": "Test item",
                    "quantity": 1,
                    "unit_price": 100.00,
                    "unit": "pz"
                }
            ],
            "payment_method": "banca"  # Test bank payment
        }
        
        response = requests.post(
            f"{BASE_URL}/api/fatture",
            json=invoice_data,
            headers=auth_headers
        )
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        
        data = response.json()
        assert "payment_method" in data, "Invoice missing payment_method field"
        assert data["payment_method"] == "banca"
        
        print(f"✓ Created invoice with payment_method: {data['payment_method']}")
        
        # Cleanup
        requests.delete(f"{BASE_URL}/api/fatture/{data['id']}", headers=auth_headers)


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
