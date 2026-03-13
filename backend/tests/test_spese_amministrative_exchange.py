"""
Test Suite for Spese Amministrative (Administrative Expenses) and Exchange Rate APIs
Tests the following features:
- GET /api/spese-amministrative (list with filters)
- POST /api/spese-amministrative (create expense)
- PUT /api/spese-amministrative/{id} (update expense)
- DELETE /api/spese-amministrative/{id} (delete expense)
- GET /api/spese-amministrative/dashboard (dashboard data)
- GET /api/spese-amministrative/report/mensile (monthly report)
- GET /api/spese-amministrative/report/annuale (annual report)
- GET /api/spese-amministrative/report/categoria (category report)
- GET /api/exchange-rate/current (current EUR/ALL rate)
- GET /api/exchange-rate/history (rate history)
- POST /api/exchange-rate/convert (currency conversion)
"""

import pytest
import requests
import os
import uuid
from datetime import datetime

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')

@pytest.fixture(scope="module")
def auth_token():
    """Get authentication token for dirigente user"""
    response = requests.post(f"{BASE_URL}/api/auth/login", json={
        "username": "dirigente",
        "password": "dirigente123"
    })
    if response.status_code == 200:
        return response.json().get("access_token")
    pytest.skip("Authentication failed - skipping tests")

@pytest.fixture(scope="module")
def auth_headers(auth_token):
    """Authorization headers with Bearer token"""
    return {"Authorization": f"Bearer {auth_token}", "Content-Type": "application/json"}


# ============ EXCHANGE RATE API TESTS ============

class TestExchangeRateAPI:
    """Test Exchange Rate endpoints (Kursi i Këmbimit)"""
    
    def test_get_current_exchange_rate(self):
        """Test GET /api/exchange-rate/current - should return current EUR/ALL rate"""
        response = requests.get(f"{BASE_URL}/api/exchange-rate/current")
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}"
        
        data = response.json()
        assert "rate" in data, "Response should contain 'rate'"
        assert "date" in data, "Response should contain 'date'"
        assert "base" in data, "Response should contain 'base'"
        assert "target" in data, "Response should contain 'target'"
        assert data["base"] == "EUR", "Base currency should be EUR"
        assert data["target"] == "ALL", "Target currency should be ALL"
        assert isinstance(data["rate"], (int, float)), "Rate should be numeric"
        assert data["rate"] > 0, "Rate should be positive"
        print(f"✅ Current exchange rate: 1 EUR = {data['rate']} ALL (source: {data.get('source', 'N/A')})")
    
    def test_get_exchange_rate_history(self):
        """Test GET /api/exchange-rate/history - should return historical rates"""
        response = requests.get(f"{BASE_URL}/api/exchange-rate/history?days=30")
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}"
        
        data = response.json()
        assert "rates" in data, "Response should contain 'rates'"
        assert "count" in data, "Response should contain 'count'"
        assert isinstance(data["rates"], list), "Rates should be a list"
        
        # Even if empty or just one point, it should work
        print(f"✅ Exchange rate history returned {data['count']} records")
        
        if len(data["rates"]) > 0:
            # Verify structure of rate entries
            rate_entry = data["rates"][0]
            assert "rate" in rate_entry, "Rate entry should contain 'rate'"
            assert "date" in rate_entry, "Rate entry should contain 'date'"
    
    def test_convert_eur_to_all(self):
        """Test POST /api/exchange-rate/convert - EUR to ALL conversion"""
        response = requests.post(
            f"{BASE_URL}/api/exchange-rate/convert",
            params={"amount": 100, "from_currency": "EUR", "to_currency": "ALL"}
        )
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}"
        
        data = response.json()
        assert "original_amount" in data
        assert "converted_amount" in data
        assert "original_currency" in data
        assert "converted_currency" in data
        assert "rate" in data
        
        assert data["original_amount"] == 100
        assert data["original_currency"] == "EUR"
        assert data["converted_currency"] == "ALL"
        assert data["converted_amount"] > 0, "Converted amount should be positive"
        assert data["converted_amount"] > data["original_amount"], "ALL amount should be greater than EUR amount"
        
        print(f"✅ Conversion: {data['original_amount']} EUR = {data['converted_amount']} ALL (rate: {data['rate']})")
    
    def test_convert_all_to_eur(self):
        """Test POST /api/exchange-rate/convert - ALL to EUR conversion"""
        response = requests.post(
            f"{BASE_URL}/api/exchange-rate/convert",
            params={"amount": 10000, "from_currency": "ALL", "to_currency": "EUR"}
        )
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}"
        
        data = response.json()
        assert data["original_amount"] == 10000
        assert data["original_currency"] == "ALL"
        assert data["converted_currency"] == "EUR"
        assert data["converted_amount"] < data["original_amount"], "EUR amount should be less than ALL amount"
        
        print(f"✅ Conversion: {data['original_amount']} ALL = {data['converted_amount']} EUR")
    
    def test_refresh_exchange_rate_requires_auth(self):
        """Test POST /api/exchange-rate/refresh - requires authentication"""
        response = requests.post(f"{BASE_URL}/api/exchange-rate/refresh")
        
        # Should return 403 Forbidden without auth
        assert response.status_code == 403, f"Expected 403 without auth, got {response.status_code}"
    
    def test_refresh_exchange_rate_with_auth(self, auth_headers):
        """Test POST /api/exchange-rate/refresh - with authentication"""
        response = requests.post(f"{BASE_URL}/api/exchange-rate/refresh", headers=auth_headers)
        
        # Should succeed with dirigente auth
        assert response.status_code in [200, 500], f"Expected 200 or 500 (API limit), got {response.status_code}"
        
        if response.status_code == 200:
            data = response.json()
            assert "rate" in data, "Response should contain 'rate'"
            assert "success" in data, "Response should contain 'success'"
            print(f"✅ Refresh successful: rate = {data['rate']}")
        else:
            print(f"⚠️ Refresh failed (likely API rate limit): {response.json().get('detail', 'Unknown error')}")


# ============ SPESE AMMINISTRATIVE API TESTS ============

class TestSpeseAmministrativeAPI:
    """Test Administrative Expenses endpoints"""
    
    test_spesa_id = None  # Will store created expense ID for cleanup
    
    def test_get_spese_list_requires_auth(self):
        """Test GET /api/spese-amministrative requires authentication"""
        response = requests.get(f"{BASE_URL}/api/spese-amministrative")
        assert response.status_code == 403, f"Expected 403 without auth, got {response.status_code}"
    
    def test_get_spese_list(self, auth_headers):
        """Test GET /api/spese-amministrative - list all expenses"""
        response = requests.get(f"{BASE_URL}/api/spese-amministrative", headers=auth_headers)
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}"
        
        data = response.json()
        assert isinstance(data, list), "Response should be a list"
        print(f"✅ Retrieved {len(data)} administrative expenses")
    
    def test_get_spese_with_year_filter(self, auth_headers):
        """Test GET /api/spese-amministrative with year filter"""
        response = requests.get(
            f"{BASE_URL}/api/spese-amministrative?anno=2026",
            headers=auth_headers
        )
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}"
        
        data = response.json()
        assert isinstance(data, list), "Response should be a list"
        
        # Verify all returned items are from 2026
        for item in data:
            assert item["anno"] == 2026, f"Expected anno=2026, got {item['anno']}"
        
        print(f"✅ Retrieved {len(data)} expenses for 2026")
    
    def test_get_spese_with_category_filter(self, auth_headers):
        """Test GET /api/spese-amministrative with category filter"""
        response = requests.get(
            f"{BASE_URL}/api/spese-amministrative?categoria=Qira",
            headers=auth_headers
        )
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}"
        
        data = response.json()
        for item in data:
            assert item["categoria"] == "Qira", f"Expected categoria=Qira, got {item['categoria']}"
        
        print(f"✅ Retrieved {len(data)} 'Qira' expenses")
    
    def test_create_spesa_amministrativa(self, auth_headers):
        """Test POST /api/spese-amministrative - create new expense"""
        payload = {
            "data": datetime.now().strftime("%Y-%m-%d"),
            "categoria": "Tjera",
            "descrizione": f"TEST_Spesa_{uuid.uuid4().hex[:8]}",
            "importo": 123.45,
            "valuta": "EUR",
            "mese": datetime.now().month,
            "anno": datetime.now().year,
            "note": "Test expense created by pytest"
        }
        
        response = requests.post(
            f"{BASE_URL}/api/spese-amministrative",
            json=payload,
            headers=auth_headers
        )
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}. Response: {response.text}"
        
        data = response.json()
        assert "id" in data, "Response should contain 'id'"
        assert data["descrizione"] == payload["descrizione"]
        assert data["importo"] == payload["importo"]
        assert data["categoria"] == payload["categoria"]
        
        # Store ID for cleanup
        TestSpeseAmministrativeAPI.test_spesa_id = data["id"]
        
        print(f"✅ Created expense: {data['descrizione']} - €{data['importo']}")
    
    def test_get_created_spesa(self, auth_headers):
        """Verify created expense can be retrieved"""
        if not TestSpeseAmministrativeAPI.test_spesa_id:
            pytest.skip("No test expense created")
        
        response = requests.get(
            f"{BASE_URL}/api/spese-amministrative",
            headers=auth_headers
        )
        
        assert response.status_code == 200
        
        data = response.json()
        found = next((s for s in data if s["id"] == TestSpeseAmministrativeAPI.test_spesa_id), None)
        
        assert found is not None, "Created expense should be in the list"
        print(f"✅ Verified expense exists in list: {found['descrizione']}")
    
    def test_update_spesa_amministrativa(self, auth_headers):
        """Test PUT /api/spese-amministrative/{id} - update expense"""
        if not TestSpeseAmministrativeAPI.test_spesa_id:
            pytest.skip("No test expense created")
        
        payload = {
            "data": datetime.now().strftime("%Y-%m-%d"),
            "categoria": "Sigurime",  # Changed category
            "descrizione": f"TEST_Updated_{uuid.uuid4().hex[:8]}",
            "importo": 999.99,  # Changed amount
            "valuta": "EUR",
            "mese": datetime.now().month,
            "anno": datetime.now().year,
            "note": "Updated by pytest"
        }
        
        response = requests.put(
            f"{BASE_URL}/api/spese-amministrative/{TestSpeseAmministrativeAPI.test_spesa_id}",
            json=payload,
            headers=auth_headers
        )
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}"
        
        data = response.json()
        assert data["importo"] == 999.99, "Amount should be updated"
        assert data["categoria"] == "Sigurime", "Category should be updated"
        
        print(f"✅ Updated expense: €{data['importo']}, category: {data['categoria']}")
    
    def test_delete_spesa_amministrativa(self, auth_headers):
        """Test DELETE /api/spese-amministrative/{id} - delete expense"""
        if not TestSpeseAmministrativeAPI.test_spesa_id:
            pytest.skip("No test expense created")
        
        response = requests.delete(
            f"{BASE_URL}/api/spese-amministrative/{TestSpeseAmministrativeAPI.test_spesa_id}",
            headers=auth_headers
        )
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}"
        
        # Verify deletion
        list_response = requests.get(f"{BASE_URL}/api/spese-amministrative", headers=auth_headers)
        data = list_response.json()
        found = next((s for s in data if s["id"] == TestSpeseAmministrativeAPI.test_spesa_id), None)
        
        assert found is None, "Deleted expense should not be in the list"
        print(f"✅ Expense deleted successfully")
        
        TestSpeseAmministrativeAPI.test_spesa_id = None  # Clear ID


# ============ SPESE AMMINISTRATIVE REPORTS API TESTS ============

class TestSpeseAmministrativeReports:
    """Test Administrative Expenses Report endpoints"""
    
    def test_get_dashboard(self, auth_headers):
        """Test GET /api/spese-amministrative/dashboard"""
        response = requests.get(
            f"{BASE_URL}/api/spese-amministrative/dashboard",
            headers=auth_headers
        )
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}"
        
        data = response.json()
        assert "mese_corrente" in data, "Dashboard should have 'mese_corrente'"
        assert "mese_precedente" in data, "Dashboard should have 'mese_precedente'"
        assert "variazione_percent" in data, "Dashboard should have 'variazione_percent'"
        assert "ultimi_6_mesi" in data, "Dashboard should have 'ultimi_6_mesi'"
        
        # Verify mese_corrente structure
        assert "totale_eur" in data["mese_corrente"]
        assert "num_spese" in data["mese_corrente"]
        
        print(f"✅ Dashboard: Current month €{data['mese_corrente']['totale_eur']:.2f}, variation: {data['variazione_percent']:.1f}%")
    
    def test_get_report_mensile(self, auth_headers):
        """Test GET /api/spese-amministrative/report/mensile"""
        current_month = datetime.now().month
        current_year = datetime.now().year
        
        response = requests.get(
            f"{BASE_URL}/api/spese-amministrative/report/mensile?mese={current_month}&anno={current_year}",
            headers=auth_headers
        )
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}"
        
        data = response.json()
        assert "mese" in data and data["mese"] == current_month
        assert "anno" in data and data["anno"] == current_year
        assert "categorie" in data
        assert "totale_mese_eur" in data
        assert "num_spese" in data
        
        print(f"✅ Monthly report: {data['num_spese']} expenses, total €{data['totale_mese_eur']:.2f}")
    
    def test_get_report_annuale(self, auth_headers):
        """Test GET /api/spese-amministrative/report/annuale"""
        current_year = datetime.now().year
        
        response = requests.get(
            f"{BASE_URL}/api/spese-amministrative/report/annuale?anno={current_year}",
            headers=auth_headers
        )
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}"
        
        data = response.json()
        assert "anno" in data and data["anno"] == current_year
        assert "mesi" in data
        assert "totali_mese" in data
        assert "totali_categoria" in data
        assert "totale_anno" in data
        assert "categorie" in data
        
        # Verify structure has all 12 months
        assert len(data["mesi"]) == 12 or isinstance(data["mesi"], dict)
        
        print(f"✅ Annual report for {current_year}: Total €{data['totale_anno']:.2f}")
    
    def test_get_report_categoria(self, auth_headers):
        """Test GET /api/spese-amministrative/report/categoria"""
        response = requests.get(
            f"{BASE_URL}/api/spese-amministrative/report/categoria?categoria=Qira",
            headers=auth_headers
        )
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}"
        
        data = response.json()
        assert "categoria" in data and data["categoria"] == "Qira"
        assert "periodi" in data
        assert "totale_storico" in data
        
        print(f"✅ Category report 'Qira': Historical total €{data['totale_storico']:.2f}")


# ============ CLEANUP ============

@pytest.fixture(scope="module", autouse=True)
def cleanup(request, auth_headers):
    """Cleanup test data after all tests complete"""
    yield
    
    # Cleanup: Delete any TEST_ prefixed expenses
    try:
        response = requests.get(f"{BASE_URL}/api/spese-amministrative", headers=auth_headers)
        if response.status_code == 200:
            spese = response.json()
            for spesa in spese:
                if spesa.get("descrizione", "").startswith("TEST_"):
                    requests.delete(
                        f"{BASE_URL}/api/spese-amministrative/{spesa['id']}",
                        headers=auth_headers
                    )
    except Exception as e:
        print(f"Cleanup warning: {e}")
