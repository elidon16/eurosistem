"""
Test suite for Cantieri Profit Margin Endpoint
Tests the GET /api/stats/cantieri-profit-margin endpoint that calculates:
Formula: (Budget Contratto + Varianti Approvate) - (Fatture Acquisto + Stipendi + Costi Fissi proporzionali)
"""
import pytest
import requests
import os

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')

@pytest.fixture(scope="module")
def auth_token():
    """Authenticate as dirigente and get token"""
    response = requests.post(f"{BASE_URL}/api/auth/login", json={
        "username": "dirigente",
        "password": "string"
    })
    assert response.status_code == 200, f"Login failed: {response.text}"
    return response.json()["access_token"]

@pytest.fixture(scope="module")
def auth_headers(auth_token):
    """Create authorization headers"""
    return {"Authorization": f"Bearer {auth_token}"}


class TestCantieriProfitMarginEndpoint:
    """Test cases for cantieri profit margin calculations"""
    
    def test_endpoint_returns_200(self, auth_headers):
        """Test that the endpoint returns 200 OK"""
        response = requests.get(
            f"{BASE_URL}/api/stats/cantieri-profit-margin",
            headers=auth_headers
        )
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        print(f"✓ Endpoint returns 200 OK")
    
    def test_response_structure(self, auth_headers):
        """Test that the response has correct structure with cantieri list and summary"""
        response = requests.get(
            f"{BASE_URL}/api/stats/cantieri-profit-margin",
            headers=auth_headers
        )
        data = response.json()
        
        # Check top-level structure
        assert "cantieri" in data, "Response missing 'cantieri' key"
        assert "summary" in data, "Response missing 'summary' key"
        assert isinstance(data["cantieri"], list), "'cantieri' should be a list"
        
        # Check summary structure
        summary = data["summary"]
        assert "totale_ricavi" in summary, "Summary missing 'totale_ricavi'"
        assert "totale_costi" in summary, "Summary missing 'totale_costi'"
        assert "margine_complessivo" in summary, "Summary missing 'margine_complessivo'"
        assert "margine_percentuale" in summary, "Summary missing 'margine_percentuale'"
        assert "cantieri_profittevoli" in summary, "Summary missing 'cantieri_profittevoli'"
        assert "cantieri_in_perdita" in summary, "Summary missing 'cantieri_in_perdita'"
        
        print(f"✓ Response structure is correct")
        print(f"  Summary: {summary}")
    
    def test_cantiere_item_structure(self, auth_headers):
        """Test that each cantiere item has correct structure"""
        response = requests.get(
            f"{BASE_URL}/api/stats/cantieri-profit-margin",
            headers=auth_headers
        )
        data = response.json()
        
        if len(data["cantieri"]) > 0:
            cantiere = data["cantieri"][0]
            
            # Check required fields
            assert "cantiere_id" in cantiere, "Missing 'cantiere_id'"
            assert "cantiere_name" in cantiere, "Missing 'cantiere_name'"
            assert "ricavi" in cantiere, "Missing 'ricavi'"
            assert "costi" in cantiere, "Missing 'costi'"
            assert "margine" in cantiere, "Missing 'margine'"
            assert "margine_percentuale" in cantiere, "Missing 'margine_percentuale'"
            assert "is_profitable" in cantiere, "Missing 'is_profitable'"
            
            # Check ricavi sub-structure
            ricavi = cantiere["ricavi"]
            assert "budget_contratto" in ricavi, "Missing 'budget_contratto' in ricavi"
            assert "varianti_approvate" in ricavi, "Missing 'varianti_approvate' in ricavi"
            assert "totale" in ricavi, "Missing 'totale' in ricavi"
            
            # Check costi sub-structure
            costi = cantiere["costi"]
            assert "fatture_acquisto" in costi, "Missing 'fatture_acquisto' in costi"
            assert "stipendi_operai" in costi, "Missing 'stipendi_operai' in costi"
            assert "costi_fissi_proporzionali" in costi, "Missing 'costi_fissi_proporzionali' in costi"
            assert "totale" in costi, "Missing 'totale' in costi"
            
            print(f"✓ Cantiere item structure is correct")
            print(f"  First cantiere: {cantiere['cantiere_name']}")
            print(f"  Ricavi: €{cantiere['ricavi']['totale']}, Costi: €{cantiere['costi']['totale']}, Margine: €{cantiere['margine']}")
        else:
            print("⚠ No cantieri found to test item structure")
    
    def test_cantieri_sorted_by_margin(self, auth_headers):
        """Test that cantieri are sorted by margin (most profitable first)"""
        response = requests.get(
            f"{BASE_URL}/api/stats/cantieri-profit-margin",
            headers=auth_headers
        )
        data = response.json()
        cantieri = data["cantieri"]
        
        if len(cantieri) >= 2:
            margins = [c["margine"] for c in cantieri]
            # Verify sorted in descending order
            assert margins == sorted(margins, reverse=True), "Cantieri should be sorted by margin (descending)"
            print(f"✓ Cantieri are sorted by margin (most profitable first)")
            print(f"  Margins: {margins[:5]}...")  # Show first 5
        else:
            print("⚠ Not enough cantieri to test sorting")
    
    def test_is_profitable_flag_accuracy(self, auth_headers):
        """Test that is_profitable flag is correctly set based on margin"""
        response = requests.get(
            f"{BASE_URL}/api/stats/cantieri-profit-margin",
            headers=auth_headers
        )
        data = response.json()
        
        for cantiere in data["cantieri"]:
            expected_profitable = cantiere["margine"] >= 0
            assert cantiere["is_profitable"] == expected_profitable, \
                f"is_profitable flag incorrect for {cantiere['cantiere_name']}: margin={cantiere['margine']}, is_profitable={cantiere['is_profitable']}"
        
        print(f"✓ is_profitable flags are correct for all {len(data['cantieri'])} cantieri")
    
    def test_summary_counts_match(self, auth_headers):
        """Test that summary counts match the actual cantieri list"""
        response = requests.get(
            f"{BASE_URL}/api/stats/cantieri-profit-margin",
            headers=auth_headers
        )
        data = response.json()
        cantieri = data["cantieri"]
        summary = data["summary"]
        
        actual_profitable = len([c for c in cantieri if c["is_profitable"]])
        actual_in_perdita = len([c for c in cantieri if not c["is_profitable"]])
        
        assert summary["cantieri_profittevoli"] == actual_profitable, \
            f"cantieri_profittevoli mismatch: summary={summary['cantieri_profittevoli']}, actual={actual_profitable}"
        assert summary["cantieri_in_perdita"] == actual_in_perdita, \
            f"cantieri_in_perdita mismatch: summary={summary['cantieri_in_perdita']}, actual={actual_in_perdita}"
        
        print(f"✓ Summary counts match: {actual_profitable} profitable, {actual_in_perdita} in loss")
    
    def test_margin_calculation_formula(self, auth_headers):
        """Test that margin is calculated correctly (ricavi - costi)"""
        response = requests.get(
            f"{BASE_URL}/api/stats/cantieri-profit-margin",
            headers=auth_headers
        )
        data = response.json()
        
        for cantiere in data["cantieri"]:
            expected_margine = cantiere["ricavi"]["totale"] - cantiere["costi"]["totale"]
            # Allow small floating point difference
            assert abs(cantiere["margine"] - expected_margine) < 0.01, \
                f"Margin calculation incorrect for {cantiere['cantiere_name']}"
        
        print(f"✓ Margin calculations are correct")
    
    def test_unauthorized_access_returns_403(self):
        """Test that endpoint requires dirigente/finanze role"""
        # Try without auth
        response = requests.get(f"{BASE_URL}/api/stats/cantieri-profit-margin")
        assert response.status_code in [401, 403], f"Expected 401/403 without auth, got {response.status_code}"
        print(f"✓ Endpoint requires authentication (status {response.status_code})")


class TestCantieriProfitMarginDetails:
    """Detailed tests for profit margin data"""
    
    def test_print_all_cantieri_details(self, auth_headers):
        """Print all cantieri with their profit margins for verification"""
        response = requests.get(
            f"{BASE_URL}/api/stats/cantieri-profit-margin",
            headers=auth_headers
        )
        data = response.json()
        
        print("\n" + "="*80)
        print("CANTIERI PROFIT MARGIN REPORT")
        print("="*80)
        
        print(f"\n📊 SUMMARY:")
        print(f"  Ricavi Totali: €{data['summary']['totale_ricavi']:,.2f}")
        print(f"  Costi Totali: €{data['summary']['totale_costi']:,.2f}")
        print(f"  Margine Complessivo: €{data['summary']['margine_complessivo']:,.2f} ({data['summary']['margine_percentuale']}%)")
        print(f"  Cantieri Profittevoli: {data['summary']['cantieri_profittevoli']}")
        print(f"  Cantieri in Perdita: {data['summary']['cantieri_in_perdita']}")
        
        print(f"\n📋 DETTAGLIO CANTIERI (ordinati per margine):")
        for i, c in enumerate(data["cantieri"], 1):
            status_icon = "✅" if c["is_profitable"] else "❌"
            print(f"\n  {i}. {c['cantiere_name']} {status_icon}")
            print(f"     Ricavi: €{c['ricavi']['totale']:,.2f} (Budget: €{c['ricavi']['budget_contratto']:,.2f}, Varianti: €{c['ricavi']['varianti_approvate']:,.2f})")
            print(f"     Costi: €{c['costi']['totale']:,.2f} (Fatture: €{c['costi']['fatture_acquisto']:,.2f}, Stipendi: €{c['costi']['stipendi_operai']:,.2f}, Fissi: €{c['costi']['costi_fissi_proporzionali']:,.2f})")
            print(f"     Margine: €{c['margine']:,.2f} ({c['margine_percentuale']}%)")
        
        print("\n" + "="*80)
        assert True  # This is a reporting test


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
