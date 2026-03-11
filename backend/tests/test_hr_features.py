"""
Test HR Features: Employee Documents, Salary Advances, and Bonuses
Tests for documenti-dipendente, anticipi, and bonus endpoints
"""
import pytest
import requests
import os
import uuid
from datetime import datetime, timedelta

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')

class TestLogin:
    """Authentication tests"""
    
    def test_login_dirigente(self):
        """Test login with dirigente credentials"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "dirigente",
            "password": "dirigente123"
        })
        assert response.status_code == 200, f"Login failed: {response.text}"
        data = response.json()
        assert "access_token" in data
        assert data["user"]["role"] == "dirigente"
        print(f"Login successful for user: {data['user']['full_name']}")
        return data["access_token"]


class TestDocumentiDipendente:
    """Employee Documents tests"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Setup: Get auth token and user ID"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "dirigente",
            "password": "dirigente123"
        })
        self.token = response.json()["access_token"]
        self.headers = {"Authorization": f"Bearer {self.token}"}
        
        # Get first user for testing
        users_response = requests.get(f"{BASE_URL}/api/users", headers=self.headers)
        self.users = users_response.json()
        self.test_user_id = self.users[0]["id"] if self.users else None
    
    def test_get_documenti_empty_filter(self):
        """Test GET /api/documenti-dipendente - list all documents"""
        response = requests.get(f"{BASE_URL}/api/documenti-dipendente", headers=self.headers)
        assert response.status_code == 200, f"Failed: {response.text}"
        data = response.json()
        assert isinstance(data, list)
        print(f"Found {len(data)} documents")
    
    def test_get_documenti_by_user(self):
        """Test GET /api/documenti-dipendente?user_id=X - filter by user"""
        if not self.test_user_id:
            pytest.skip("No user available")
        
        response = requests.get(
            f"{BASE_URL}/api/documenti-dipendente?user_id={self.test_user_id}", 
            headers=self.headers
        )
        assert response.status_code == 200, f"Failed: {response.text}"
        data = response.json()
        assert isinstance(data, list)
        # All documents should belong to the specified user
        for doc in data:
            assert doc["user_id"] == self.test_user_id
        print(f"Found {len(data)} documents for user {self.test_user_id}")
    
    def test_create_documento_and_verify(self):
        """Test POST /api/documenti-dipendente - create and verify document"""
        if not self.test_user_id:
            pytest.skip("No user available")
        
        # Create document
        doc_data = {
            "user_id": self.test_user_id,
            "categoria": "passaporto",
            "nome_documento": f"TEST_Passaporto_{uuid.uuid4().hex[:8]}",
            "file_url": "https://example.com/test.pdf",
            "data_scadenza": (datetime.now() + timedelta(days=365)).strftime("%Y-%m-%d"),
            "note": "Test document"
        }
        
        response = requests.post(
            f"{BASE_URL}/api/documenti-dipendente",
            json=doc_data,
            headers=self.headers
        )
        assert response.status_code == 200, f"Create failed: {response.text}"
        created_doc = response.json()
        
        # Verify document was created
        assert created_doc["id"] is not None
        assert created_doc["user_id"] == self.test_user_id
        assert created_doc["categoria"] == "passaporto"
        assert created_doc["nome_documento"] == doc_data["nome_documento"]
        print(f"Created document: {created_doc['id']}")
        
        # Verify with GET
        get_response = requests.get(
            f"{BASE_URL}/api/documenti-dipendente?user_id={self.test_user_id}",
            headers=self.headers
        )
        docs = get_response.json()
        created_ids = [d["id"] for d in docs]
        assert created_doc["id"] in created_ids, "Document not found in list"
        
        return created_doc["id"]
    
    def test_delete_documento(self):
        """Test DELETE /api/documenti-dipendente/{id}"""
        if not self.test_user_id:
            pytest.skip("No user available")
        
        # Create a document to delete
        doc_data = {
            "user_id": self.test_user_id,
            "categoria": "altro",
            "nome_documento": f"TEST_ToDelete_{uuid.uuid4().hex[:8]}",
            "file_url": "",
            "data_scadenza": None,
            "note": "To be deleted"
        }
        
        create_response = requests.post(
            f"{BASE_URL}/api/documenti-dipendente",
            json=doc_data,
            headers=self.headers
        )
        doc_id = create_response.json()["id"]
        
        # Delete document
        delete_response = requests.delete(
            f"{BASE_URL}/api/documenti-dipendente/{doc_id}",
            headers=self.headers
        )
        assert delete_response.status_code == 200, f"Delete failed: {delete_response.text}"
        
        # Verify deletion - document should not be in list
        get_response = requests.get(
            f"{BASE_URL}/api/documenti-dipendente?user_id={self.test_user_id}",
            headers=self.headers
        )
        docs = get_response.json()
        doc_ids = [d["id"] for d in docs]
        assert doc_id not in doc_ids, "Document was not deleted"
        print(f"Document {doc_id} deleted successfully")
    
    def test_get_documenti_in_scadenza(self):
        """Test GET /api/documenti-dipendente/in-scadenza?giorni=30"""
        response = requests.get(
            f"{BASE_URL}/api/documenti-dipendente/in-scadenza?giorni=30",
            headers=self.headers
        )
        assert response.status_code == 200, f"Failed: {response.text}"
        data = response.json()
        assert isinstance(data, list)
        print(f"Found {len(data)} documents expiring in 30 days")
    
    def test_get_categorie_documenti(self):
        """Test GET /api/categorie-documenti"""
        response = requests.get(
            f"{BASE_URL}/api/categorie-documenti",
            headers=self.headers
        )
        assert response.status_code == 200, f"Failed: {response.text}"
        data = response.json()
        assert isinstance(data, list)
        assert len(data) > 0
        assert "passaporto" in data
        assert "permesso_soggiorno" in data
        print(f"Categories: {data}")


class TestAnticipi:
    """Salary Advances tests"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Setup: Get auth token and user ID"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "dirigente",
            "password": "dirigente123"
        })
        self.token = response.json()["access_token"]
        self.headers = {"Authorization": f"Bearer {self.token}"}
        
        # Get first user for testing
        users_response = requests.get(f"{BASE_URL}/api/users", headers=self.headers)
        self.users = users_response.json()
        self.test_user_id = self.users[0]["id"] if self.users else None
    
    def test_get_anticipi_list(self):
        """Test GET /api/anticipi - list all advances"""
        response = requests.get(f"{BASE_URL}/api/anticipi", headers=self.headers)
        assert response.status_code == 200, f"Failed: {response.text}"
        data = response.json()
        assert isinstance(data, list)
        print(f"Found {len(data)} anticipi")
    
    def test_get_anticipi_by_user(self):
        """Test GET /api/anticipi?user_id=X - filter by user"""
        if not self.test_user_id:
            pytest.skip("No user available")
        
        response = requests.get(
            f"{BASE_URL}/api/anticipi?user_id={self.test_user_id}",
            headers=self.headers
        )
        assert response.status_code == 200, f"Failed: {response.text}"
        data = response.json()
        assert isinstance(data, list)
        for ant in data:
            assert ant["user_id"] == self.test_user_id
        print(f"Found {len(data)} anticipi for user {self.test_user_id}")
    
    def test_create_anticipo_contanti_and_verify(self):
        """Test POST /api/anticipi - create advance with cash and verify cassa record"""
        if not self.test_user_id:
            pytest.skip("No user available")
        
        anticipo_data = {
            "user_id": self.test_user_id,
            "importo": 100.00,
            "valuta": "EUR",
            "metodo_pagamento": "contanti",
            "banca_nome": None,
            "data_erogazione": datetime.now().strftime("%Y-%m-%d"),
            "note": "TEST_anticipo_contanti"
        }
        
        response = requests.post(
            f"{BASE_URL}/api/anticipi",
            json=anticipo_data,
            headers=self.headers
        )
        assert response.status_code == 200, f"Create failed: {response.text}"
        created = response.json()
        
        # Verify anticipo created correctly
        assert created["id"] is not None
        assert created["user_id"] == self.test_user_id
        assert created["importo"] == 100.00
        assert created["valuta"] == "EUR"
        assert created["metodo_pagamento"] == "contanti"
        assert created["recuperato"] == False
        print(f"Created anticipo: {created['id']}")
        
        # Verify anticipo appears in list
        get_response = requests.get(
            f"{BASE_URL}/api/anticipi?user_id={self.test_user_id}",
            headers=self.headers
        )
        anticipi = get_response.json()
        created_ids = [a["id"] for a in anticipi]
        assert created["id"] in created_ids
        
        # Verify cash movement was created in cassa
        cassa_response = requests.get(
            f"{BASE_URL}/api/cassa/movimenti?limit=10",
            headers=self.headers
        )
        if cassa_response.status_code == 200:
            movimenti = cassa_response.json()
            # Check if there's a movement referencing this anticipo
            matching = [m for m in movimenti if m.get("riferimento_id") == created["id"]]
            if matching:
                assert matching[0]["tipo"] == "uscita"
                assert matching[0]["importo"] == 100.00
                print("Cash outflow movement created correctly")
        
        return created["id"]
    
    def test_create_anticipo_banca(self):
        """Test POST /api/anticipi - create advance via bank transfer"""
        if not self.test_user_id:
            pytest.skip("No user available")
        
        anticipo_data = {
            "user_id": self.test_user_id,
            "importo": 200.00,
            "valuta": "EUR",
            "metodo_pagamento": "banca",
            "banca_nome": "Intesa San Paolo",
            "data_erogazione": datetime.now().strftime("%Y-%m-%d"),
            "note": "TEST_anticipo_banca"
        }
        
        response = requests.post(
            f"{BASE_URL}/api/anticipi",
            json=anticipo_data,
            headers=self.headers
        )
        assert response.status_code == 200, f"Create failed: {response.text}"
        created = response.json()
        
        assert created["metodo_pagamento"] == "banca"
        assert created["banca_nome"] == "Intesa San Paolo"
        print(f"Created bank transfer anticipo: {created['id']}")
    
    def test_get_anticipi_da_recuperare(self):
        """Test GET /api/anticipi/da-recuperare/{user_id}"""
        if not self.test_user_id:
            pytest.skip("No user available")
        
        response = requests.get(
            f"{BASE_URL}/api/anticipi/da-recuperare/{self.test_user_id}",
            headers=self.headers
        )
        assert response.status_code == 200, f"Failed: {response.text}"
        data = response.json()
        
        assert "anticipi" in data
        assert "totale_da_recuperare" in data
        assert isinstance(data["anticipi"], list)
        assert isinstance(data["totale_da_recuperare"], (int, float))
        print(f"Total to recover: {data['totale_da_recuperare']}")


class TestBonus:
    """Employee Bonus tests"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Setup: Get auth token and user ID"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "dirigente",
            "password": "dirigente123"
        })
        self.token = response.json()["access_token"]
        self.headers = {"Authorization": f"Bearer {self.token}"}
        
        # Get first user for testing
        users_response = requests.get(f"{BASE_URL}/api/users", headers=self.headers)
        self.users = users_response.json()
        self.test_user_id = self.users[0]["id"] if self.users else None
    
    def test_get_bonus_list(self):
        """Test GET /api/bonus - list all bonuses"""
        response = requests.get(f"{BASE_URL}/api/bonus", headers=self.headers)
        assert response.status_code == 200, f"Failed: {response.text}"
        data = response.json()
        assert isinstance(data, list)
        print(f"Found {len(data)} bonuses")
    
    def test_get_bonus_by_user(self):
        """Test GET /api/bonus?user_id=X - filter by user"""
        if not self.test_user_id:
            pytest.skip("No user available")
        
        response = requests.get(
            f"{BASE_URL}/api/bonus?user_id={self.test_user_id}",
            headers=self.headers
        )
        assert response.status_code == 200, f"Failed: {response.text}"
        data = response.json()
        assert isinstance(data, list)
        for b in data:
            assert b["user_id"] == self.test_user_id
        print(f"Found {len(data)} bonuses for user {self.test_user_id}")
    
    def test_create_bonus_and_verify(self):
        """Test POST /api/bonus - create and verify bonus"""
        if not self.test_user_id:
            pytest.skip("No user available")
        
        bonus_data = {
            "user_id": self.test_user_id,
            "cantiere_id": None,
            "tipo_bonus": "premio_produzione",
            "descrizione": "TEST_bonus_produzione",
            "importo": 150.00,
            "data": datetime.now().strftime("%Y-%m-%d"),
            "note": "Test bonus for production"
        }
        
        response = requests.post(
            f"{BASE_URL}/api/bonus",
            json=bonus_data,
            headers=self.headers
        )
        assert response.status_code == 200, f"Create failed: {response.text}"
        created = response.json()
        
        # Verify bonus created correctly
        assert created["id"] is not None
        assert created["user_id"] == self.test_user_id
        assert created["importo"] == 150.00
        assert created["tipo_bonus"] == "premio_produzione"
        assert created["incluso_in_payslip_id"] is None  # Not included in payslip yet
        print(f"Created bonus: {created['id']}")
        
        # Verify bonus appears in list
        get_response = requests.get(
            f"{BASE_URL}/api/bonus?user_id={self.test_user_id}",
            headers=self.headers
        )
        bonuses = get_response.json()
        created_ids = [b["id"] for b in bonuses]
        assert created["id"] in created_ids
        
        return created["id"]
    
    def test_create_bonus_with_cantiere(self):
        """Test POST /api/bonus - create bonus linked to a construction site"""
        if not self.test_user_id:
            pytest.skip("No user available")
        
        # Get a cantiere for linking
        cantieri_response = requests.get(f"{BASE_URL}/api/cantieri", headers=self.headers)
        cantieri = cantieri_response.json()
        cantiere_id = cantieri[0]["id"] if cantieri else None
        
        bonus_data = {
            "user_id": self.test_user_id,
            "cantiere_id": cantiere_id,
            "tipo_bonus": "indennita_trasferta",
            "descrizione": "TEST_bonus_trasferta",
            "importo": 50.00,
            "data": datetime.now().strftime("%Y-%m-%d"),
            "note": "Test bonus for travel"
        }
        
        response = requests.post(
            f"{BASE_URL}/api/bonus",
            json=bonus_data,
            headers=self.headers
        )
        assert response.status_code == 200, f"Create failed: {response.text}"
        created = response.json()
        
        assert created["cantiere_id"] == cantiere_id
        print(f"Created bonus with cantiere: {created['id']}")
    
    def test_get_bonus_da_includere(self):
        """Test GET /api/bonus/da-includere/{user_id}"""
        if not self.test_user_id:
            pytest.skip("No user available")
        
        response = requests.get(
            f"{BASE_URL}/api/bonus/da-includere/{self.test_user_id}",
            headers=self.headers
        )
        assert response.status_code == 200, f"Failed: {response.text}"
        data = response.json()
        
        assert "bonus" in data
        assert "totale_bonus" in data
        assert isinstance(data["bonus"], list)
        assert isinstance(data["totale_bonus"], (int, float))
        print(f"Total bonus to include: {data['totale_bonus']}")
    
    def test_get_tipi_bonus(self):
        """Test GET /api/tipi-bonus"""
        response = requests.get(
            f"{BASE_URL}/api/tipi-bonus",
            headers=self.headers
        )
        assert response.status_code == 200, f"Failed: {response.text}"
        data = response.json()
        assert isinstance(data, list)
        assert len(data) > 0
        assert "premio_produzione" in data
        assert "bonus_presenza" in data
        print(f"Bonus types: {data}")


class TestUsersNavigation:
    """Users page navigation tests"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Setup: Get auth token"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "dirigente",
            "password": "dirigente123"
        })
        self.token = response.json()["access_token"]
        self.headers = {"Authorization": f"Bearer {self.token}"}
    
    def test_get_users_list(self):
        """Test GET /api/users - list all users"""
        response = requests.get(f"{BASE_URL}/api/users", headers=self.headers)
        assert response.status_code == 200, f"Failed: {response.text}"
        data = response.json()
        assert isinstance(data, list)
        assert len(data) > 0
        
        # Verify user structure
        for user in data:
            assert "id" in user
            assert "username" in user
            assert "full_name" in user
            assert "role" in user
        
        print(f"Found {len(data)} users")
    
    def test_get_user_by_id(self):
        """Test GET /api/users/{id} - get single user"""
        # Get first user
        users_response = requests.get(f"{BASE_URL}/api/users", headers=self.headers)
        users = users_response.json()
        if not users:
            pytest.skip("No users available")
        
        user_id = users[0]["id"]
        response = requests.get(f"{BASE_URL}/api/users/{user_id}", headers=self.headers)
        assert response.status_code == 200, f"Failed: {response.text}"
        data = response.json()
        
        assert data["id"] == user_id
        print(f"Retrieved user: {data['full_name']} ({data['role']})")


class TestCleanup:
    """Cleanup test data"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Setup: Get auth token"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "dirigente",
            "password": "dirigente123"
        })
        self.token = response.json()["access_token"]
        self.headers = {"Authorization": f"Bearer {self.token}"}
    
    def test_cleanup_test_documents(self):
        """Clean up TEST_ prefixed documents"""
        response = requests.get(f"{BASE_URL}/api/documenti-dipendente", headers=self.headers)
        if response.status_code == 200:
            docs = response.json()
            test_docs = [d for d in docs if d.get("nome_documento", "").startswith("TEST_")]
            for doc in test_docs:
                requests.delete(
                    f"{BASE_URL}/api/documenti-dipendente/{doc['id']}",
                    headers=self.headers
                )
                print(f"Cleaned up document: {doc['id']}")
        print("Test documents cleanup complete")


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
