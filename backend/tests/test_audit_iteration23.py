"""
Iteration 23 - Backend API Tests for Complete Audit
Testing: Auth, Vehicles, Equipment, Alerts, Users, Pagat Administrative
"""
import pytest
import requests
import os

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')

class TestAuthAPI:
    """Test authentication endpoints"""
    
    def test_login_success(self):
        """Test successful login with correct credentials"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "dirigente",
            "password": "string"
        })
        assert response.status_code == 200
        data = response.json()
        assert "access_token" in data
        assert "user" in data
        assert data["user"]["role"] == "dirigente"
        print(f"Login successful: {data['user']['full_name']}")
    
    def test_login_invalid_credentials(self):
        """Test login with wrong credentials"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "dirigente",
            "password": "wrong_password"
        })
        assert response.status_code == 401


class TestVehiclesAPI:
    """Test vehicles (Automjetet) endpoints"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Get auth token for authenticated requests"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "dirigente",
            "password": "string"
        })
        self.token = response.json()["access_token"]
        self.headers = {"Authorization": f"Bearer {self.token}"}
    
    def test_get_vehicles(self):
        """Test GET /api/vehicles"""
        response = requests.get(f"{BASE_URL}/api/vehicles", headers=self.headers)
        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, list)
        print(f"Found {len(data)} vehicles")
    
    def test_vehicle_details(self):
        """Test GET /api/vehicles/:id returns vehicle with all fields"""
        # First get a vehicle
        response = requests.get(f"{BASE_URL}/api/vehicles", headers=self.headers)
        vehicles = response.json()
        
        if vehicles:
            vehicle_id = vehicles[0]["id"]
            response = requests.get(f"{BASE_URL}/api/vehicles/{vehicle_id}", headers=self.headers)
            assert response.status_code == 200
            
            data = response.json()
            # Check vehicle has expected fields
            assert "marka" in data
            assert "modello" in data
            assert "targa" in data
            assert "attivo" in data
            print(f"Vehicle details: {data['marka']} {data['modello']} - {data['targa']}")
    
    def test_create_vehicle(self):
        """Test POST /api/vehicles"""
        payload = {
            "marka": "TEST_Volkswagen",
            "modello": "Transporter",
            "targa": "TEST_VW_123",
            "anno": 2023,
            "colore": "Bianco",
            "conducente_id": None,
            "attivo": True
        }
        response = requests.post(f"{BASE_URL}/api/vehicles", json=payload, headers=self.headers)
        assert response.status_code in [200, 201]
        
        data = response.json()
        assert data["marka"] == "TEST_Volkswagen"
        print(f"Created vehicle: {data['targa']}")
        
        # Cleanup
        requests.delete(f"{BASE_URL}/api/vehicles/{data['id']}", headers=self.headers)


class TestEquipmentAPI:
    """Test equipment (Pajisjet) endpoints"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Get auth token for authenticated requests"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "dirigente",
            "password": "string"
        })
        self.token = response.json()["access_token"]
        self.headers = {"Authorization": f"Bearer {self.token}"}
    
    def test_get_equipment(self):
        """Test GET /api/equipment"""
        response = requests.get(f"{BASE_URL}/api/equipment", headers=self.headers)
        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, list)
        print(f"Found {len(data)} equipment items")
    
    def test_create_equipment(self):
        """Test POST /api/equipment with correct field names"""
        payload = {
            "nome": "TEST_Trapano",
            "tipo": "utensile_elettrico",  # Required field!
            "marca": "Bosch",
            "modello": "GSB 18V-55",
            "numero_seriale": "TEST_SN123",
            "anno_acquisto": 2023,
            "valore_acquisto": 150.00,
            "note": "Test equipment"
        }
        response = requests.post(f"{BASE_URL}/api/equipment", json=payload, headers=self.headers)
        
        # Print response for debugging if it fails
        if response.status_code not in [200, 201]:
            print(f"Create equipment failed: {response.status_code} - {response.text}")
        
        assert response.status_code in [200, 201]
        
        data = response.json()
        assert data["nome"] == "TEST_Trapano"
        assert data["tipo"] == "utensile_elettrico"
        print(f"Created equipment: {data['nome']}")
        
        # Cleanup
        requests.delete(f"{BASE_URL}/api/equipment/{data['id']}", headers=self.headers)


class TestAlertsAPI:
    """Test alerts (Alerte) endpoints"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Get auth token for authenticated requests"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "dirigente",
            "password": "string"
        })
        self.token = response.json()["access_token"]
        self.headers = {"Authorization": f"Bearer {self.token}"}
    
    def test_get_alerts(self):
        """Test GET /api/alerts"""
        response = requests.get(f"{BASE_URL}/api/alerts", headers=self.headers)
        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, list)
        print(f"Found {len(data)} alerts")
        
        # Check alert structure if any exist
        if data:
            alert = data[0]
            assert "title" in alert
            assert "message" in alert
            assert "severity" in alert
    
    def test_get_unresolved_alerts(self):
        """Test GET /api/alerts?resolved=false"""
        response = requests.get(f"{BASE_URL}/api/alerts?resolved=false", headers=self.headers)
        assert response.status_code == 200
        data = response.json()
        print(f"Found {len(data)} unresolved alerts")


class TestUsersAPI:
    """Test users (Përdoruesit) endpoints"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Get auth token for authenticated requests"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "dirigente",
            "password": "string"
        })
        self.token = response.json()["access_token"]
        self.headers = {"Authorization": f"Bearer {self.token}"}
    
    def test_get_users(self):
        """Test GET /api/users"""
        response = requests.get(f"{BASE_URL}/api/users", headers=self.headers)
        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, list)
        print(f"Found {len(data)} users")
    
    def test_create_user_teknik(self):
        """Test POST /api/users - create Teknik user"""
        payload = {
            "username": "TEST_teknik_user",
            "password": "test123",
            "full_name": "Test Teknik",
            "role": "operaio",
            "email": "test_teknik@test.com",
            "tipo_dipendente": "teknik",
            "tariffa_oraria": 15.00,
            "specializzazione": "elektricist"
        }
        response = requests.post(f"{BASE_URL}/api/users", json=payload, headers=self.headers)
        
        if response.status_code not in [200, 201]:
            print(f"Create user failed: {response.text}")
        
        assert response.status_code in [200, 201]
        
        data = response.json()
        assert data["full_name"] == "Test Teknik"
        assert data["tipo_dipendente"] == "teknik"
        print(f"Created Teknik user: {data['username']}")
        
        # Cleanup
        requests.delete(f"{BASE_URL}/api/users/{data['id']}", headers=self.headers)
    
    def test_create_user_administrativ(self):
        """Test POST /api/users - create Administrativ user"""
        payload = {
            "username": "TEST_admin_user",
            "password": "test123",
            "full_name": "Test Admin",
            "role": "operaio",
            "email": "test_admin@test.com",
            "tipo_dipendente": "administrativ",
            "stipendio_mensile": 1500.00,
            "ruolo_admin": "kontabilist"
        }
        response = requests.post(f"{BASE_URL}/api/users", json=payload, headers=self.headers)
        
        if response.status_code not in [200, 201]:
            print(f"Create admin user failed: {response.text}")
        
        assert response.status_code in [200, 201]
        
        data = response.json()
        assert data["tipo_dipendente"] == "administrativ"
        print(f"Created Administrativ user: {data['username']}")
        
        # Cleanup
        requests.delete(f"{BASE_URL}/api/users/{data['id']}", headers=self.headers)


class TestPagatAdministrativeAPI:
    """Test Pagat Administrative endpoints"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Get auth token for authenticated requests"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "dirigente",
            "password": "string"
        })
        self.token = response.json()["access_token"]
        self.headers = {"Authorization": f"Bearer {self.token}"}
    
    def test_get_pagat(self):
        """Test GET /api/pagat"""
        response = requests.get(f"{BASE_URL}/api/pagat", headers=self.headers)
        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, list)
        print(f"Found {len(data)} pagat records")
    
    def test_get_dipendenti_administrativ(self):
        """Test GET /api/pagat/dipendenti-administrativ"""
        response = requests.get(f"{BASE_URL}/api/pagat/dipendenti-administrativ", headers=self.headers)
        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, list)
        print(f"Found {len(data)} administrative employees")


class TestCantieriAPI:
    """Test cantieri (Kantieret) endpoints"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Get auth token for authenticated requests"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "dirigente",
            "password": "string"
        })
        self.token = response.json()["access_token"]
        self.headers = {"Authorization": f"Bearer {self.token}"}
    
    def test_get_cantieri(self):
        """Test GET /api/cantieri"""
        response = requests.get(f"{BASE_URL}/api/cantieri", headers=self.headers)
        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, list)
        print(f"Found {len(data)} cantieri")
    
    def test_get_active_cantieri(self):
        """Test GET /api/cantieri?status=attivo"""
        response = requests.get(f"{BASE_URL}/api/cantieri?status=attivo", headers=self.headers)
        assert response.status_code == 200
        data = response.json()
        print(f"Found {len(data)} active cantieri")


class TestBanksAPI:
    """Test banks (Bankat) configuration"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Get auth token for authenticated requests"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "dirigente",
            "password": "string"
        })
        self.token = response.json()["access_token"]
        self.headers = {"Authorization": f"Bearer {self.token}"}
    
    def test_get_banks(self):
        """Test GET /api/banks"""
        response = requests.get(f"{BASE_URL}/api/banks", headers=self.headers)
        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, list)
        print(f"Found {len(data)} banks")


class TestNotificationsAPI:
    """Test notifications (Njoftimet) endpoints"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Get auth token for authenticated requests"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "dirigente",
            "password": "string"
        })
        self.token = response.json()["access_token"]
        self.headers = {"Authorization": f"Bearer {self.token}"}
    
    def test_get_notifications(self):
        """Test GET /api/notifiche"""
        response = requests.get(f"{BASE_URL}/api/notifiche", headers=self.headers)
        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, list)
        print(f"Found {len(data)} notifications")
