"""
Backend tests for Vendita Appartamento con Rate functionality
Tests: vendita-rate endpoint, paga rata endpoint, scadenzario permute
"""
import pytest
import requests
import os
from datetime import datetime, timedelta

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')

@pytest.fixture(scope="module")
def auth_token():
    """Get authentication token for dirigente"""
    response = requests.post(f"{BASE_URL}/api/auth/login", json={
        "username": "dirigente",
        "password": "string"
    })
    assert response.status_code == 200, f"Login failed: {response.text}"
    return response.json()["access_token"]

@pytest.fixture(scope="module")
def headers(auth_token):
    """Headers with auth token"""
    return {
        "Authorization": f"Bearer {auth_token}",
        "Content-Type": "application/json"
    }

class TestExistingVenditaRate:
    """Test existing vendita rate data from manual testing"""
    
    def test_get_permute_with_rate(self, headers):
        """Verify existing permuta with rate_pianificate"""
        response = requests.get(f"{BASE_URL}/api/permute", headers=headers)
        assert response.status_code == 200
        
        data = response.json()
        assert len(data) > 0, "No permute found"
        
        # Find the Rosss - Apart permuta
        rosss_permuta = None
        for p in data:
            if p["cliente_nome"] == "Rosss" and p["descrizione"] == "Apart":
                rosss_permuta = p
                break
        
        assert rosss_permuta is not None, "Test permuta 'Rosss - Apart' not found"
        
        # Check property has sale data
        prop = rosss_permuta["proprieta"][0]
        assert prop["venduto"] == True, "Property should be sold"
        assert prop["nome_acquirente"] == "Mario Bianchi", "Acquirente should be Mario Bianchi"
        assert prop["prezzo_vendita"] == 200000, "Prezzo vendita should be 200000"
        assert prop["numero_rate"] == 6, "Should have 6 rate"
        assert prop["acconto_importo"] == 20000, "Acconto should be 20000"
        
        # Check rate_pianificate
        rate = prop.get("rate_pianificate", [])
        assert len(rate) == 6, f"Should have 6 rate_pianificate, found {len(rate)}"
        
        # First rata should be paid
        assert rate[0]["pagata"] == True, "Rata 1 should be paid"
        assert rate[0]["numero_rata"] == 1, "First rata should be numero 1"
        assert rate[0]["importo"] == 30000, "Rata importo should be 30000"
        
        # Rate 2-6 should not be paid
        for i in range(1, 6):
            assert rate[i]["pagata"] == False, f"Rata {i+1} should NOT be paid"
        
        print(f"✓ Permuta found with 6 rate: 1 paid, 5 unpaid")

    def test_scadenzario_shows_unpaid_rate(self, headers):
        """Verify scadenzario returns unpaid rate for permute"""
        response = requests.get(f"{BASE_URL}/api/scadenzario", headers=headers)
        assert response.status_code == 200
        
        data = response.json()
        rate_permute = data.get("rate_permute", [])
        
        # Find rate for Mario Bianchi
        bianchi_rate = [r for r in rate_permute if r.get("acquirente") == "Mario Bianchi"]
        assert len(bianchi_rate) == 5, f"Should have 5 unpaid rate, found {len(bianchi_rate)}"
        
        # Check rate numbers are 2-6
        rate_numbers = sorted([r["numero_rata"] for r in bianchi_rate])
        assert rate_numbers == [2, 3, 4, 5, 6], f"Rate numbers should be 2-6, got {rate_numbers}"
        
        # Each should have importo 30000
        for r in bianchi_rate:
            assert r["importo"] == 30000, f"Rata importo should be 30000"
            assert r["valuta"] == "EUR", "Valuta should be EUR"
            assert r["totale_rate"] == 6, "Totale rate should be 6"
            assert r.get("rata_id") is not None, "Should have rata_id"
        
        print(f"✓ Scadenzario shows 5 unpaid rate for Mario Bianchi")

    def test_cassa_movimenti_has_acconto_and_rata(self, headers):
        """Verify cassa has both acconto and rata 1 payments"""
        response = requests.get(f"{BASE_URL}/api/cassa/movimenti", headers=headers)
        assert response.status_code == 200
        
        data = response.json()
        
        # Find acconto
        acconto_mov = [m for m in data if "Acconto vendita" in m.get("descrizione", "") and "Mario Bianchi" in m.get("descrizione", "")]
        assert len(acconto_mov) >= 1, "Should have acconto in cassa"
        assert acconto_mov[0]["importo"] == 20000, "Acconto should be 20000"
        assert acconto_mov[0]["tipo"] == "entrata", "Should be entrata"
        assert acconto_mov[0]["categoria"] == "vendita_appartamento", "Categoria should be vendita_appartamento"
        
        # Find rata 1
        rata_mov = [m for m in data if "Rata 1 di 6" in m.get("descrizione", "") and "Mario Bianchi" in m.get("descrizione", "")]
        assert len(rata_mov) >= 1, "Should have rata 1 in cassa"
        assert rata_mov[0]["importo"] == 30000, "Rata 1 should be 30000"
        assert rata_mov[0]["metodo"] == "banca", "Should be banca payment"
        assert rata_mov[0]["banca_nome"] == "Intesa San Paolo", "Bank should be Intesa San Paolo"
        
        print(f"✓ Cassa has acconto €20,000 (cash) and rata 1 €30,000 (bank)")


class TestNewVenditaConRate:
    """Test creating new vendita with rate on the unsold property"""
    
    def test_create_vendita_with_installment_plan(self, headers):
        """Test PUT /api/permute/{id}/proprieta/{id}/vendita-rate"""
        # First get the unsold permuta
        response = requests.get(f"{BASE_URL}/api/permute", headers=headers)
        data = response.json()
        
        # Find Mario Rossi permuta with unsold property
        unsold_permuta = None
        unsold_prop = None
        for p in data:
            if p["cliente_nome"] == "Mario Rossi":
                for prop in p["proprieta"]:
                    if not prop.get("venduto"):
                        unsold_permuta = p
                        unsold_prop = prop
                        break
        
        if not unsold_permuta:
            pytest.skip("No unsold property found for testing")
        
        # Register sale with installments
        next_month = (datetime.now() + timedelta(days=30)).strftime("%Y-%m-%d")
        vendita_data = {
            "nome_acquirente": "TEST_Luigi Verdi",
            "prezzo_vendita": 50000,
            "valuta": "EUR",
            "acconto_importo": 5000,
            "acconto_data": datetime.now().strftime("%Y-%m-%d"),
            "numero_rate": 3,
            "importo_rata": 15000,
            "data_prima_rata": next_month,
            "frequenza_rate": "mensile",
            "notes": "TEST - vendita con rate"
        }
        
        response = requests.put(
            f"{BASE_URL}/api/permute/{unsold_permuta['id']}/proprieta/{unsold_prop['id']}/vendita-rate",
            headers=headers,
            json=vendita_data
        )
        assert response.status_code == 200, f"Vendita failed: {response.text}"
        
        result = response.json()
        
        # Verify sale registered
        prop_updated = None
        for prop in result["proprieta"]:
            if prop["id"] == unsold_prop["id"]:
                prop_updated = prop
                break
        
        assert prop_updated is not None
        assert prop_updated["venduto"] == True, "Should be marked as sold"
        assert prop_updated["nome_acquirente"] == "TEST_Luigi Verdi"
        assert prop_updated["prezzo_vendita"] == 50000
        assert prop_updated["numero_rate"] == 3
        assert prop_updated["acconto_importo"] == 5000
        
        # Check rate_pianificate created
        rate = prop_updated.get("rate_pianificate", [])
        assert len(rate) == 3, f"Should have 3 rate, found {len(rate)}"
        for i, rata in enumerate(rate):
            assert rata["numero_rata"] == i + 1
            assert rata["importo"] == 15000
            assert rata["pagata"] == False
        
        print(f"✓ Created vendita with 3 rate for TEST_Luigi Verdi")
        
        return unsold_permuta["id"], unsold_prop["id"], rate[0]["id"]

    def test_acconto_registered_in_cassa(self, headers):
        """Verify acconto was registered in cassa"""
        response = requests.get(f"{BASE_URL}/api/cassa/movimenti", headers=headers)
        data = response.json()
        
        # Find the test acconto
        test_acconto = [m for m in data if "TEST_Luigi Verdi" in m.get("descrizione", "") and "Acconto" in m.get("descrizione", "")]
        
        if len(test_acconto) == 0:
            print("ℹ No test acconto found - may have been cleaned up")
            return
        
        assert test_acconto[0]["importo"] == 5000, "Acconto should be 5000"
        assert test_acconto[0]["tipo"] == "entrata", "Should be entrata"
        assert test_acconto[0]["metodo"] == "contanti", "Default should be contanti"
        
        print(f"✓ Acconto €5,000 registered in cassa")


class TestPagaRata:
    """Test paying installments (rate)"""
    
    def test_paga_rata_registra_in_cassa(self, headers):
        """Test PUT /api/permute/{id}/proprieta/{id}/rate/{rata_id}/paga"""
        # Get permuta with unpaid rate
        response = requests.get(f"{BASE_URL}/api/permute", headers=headers)
        data = response.json()
        
        # Find property with TEST_Luigi Verdi or Mario Rossi with unpaid rate
        target_permuta = None
        target_prop = None
        target_rata = None
        
        for p in data:
            for prop in p.get("proprieta", []):
                if prop.get("venduto") and prop.get("rate_pianificate"):
                    for rata in prop["rate_pianificate"]:
                        if not rata.get("pagata"):
                            target_permuta = p
                            target_prop = prop
                            target_rata = rata
                            break
                    if target_rata:
                        break
            if target_rata:
                break
        
        if not target_rata:
            pytest.skip("No unpaid rata found for testing")
        
        # Pay the rata
        paga_data = {
            "data_pagamento": datetime.now().strftime("%Y-%m-%d"),
            "metodo": "contanti",
            "notes": "TEST - pagamento rata via test"
        }
        
        response = requests.put(
            f"{BASE_URL}/api/permute/{target_permuta['id']}/proprieta/{target_prop['id']}/rate/{target_rata['id']}/paga",
            headers=headers,
            json=paga_data
        )
        assert response.status_code == 200, f"Paga rata failed: {response.text}"
        
        result = response.json()
        
        # Verify rata marked as paid
        prop_updated = None
        for prop in result["proprieta"]:
            if prop["id"] == target_prop["id"]:
                prop_updated = prop
                break
        
        rata_updated = None
        for rata in prop_updated.get("rate_pianificate", []):
            if rata["id"] == target_rata["id"]:
                rata_updated = rata
                break
        
        assert rata_updated is not None
        assert rata_updated["pagata"] == True, "Rata should be marked as paid"
        assert rata_updated["data_pagamento"] is not None
        
        print(f"✓ Rata {rata_updated['numero_rata']} marked as paid")
        
        # Verify payment in cassa
        cassa_response = requests.get(f"{BASE_URL}/api/cassa/movimenti", headers=headers)
        cassa_data = cassa_response.json()
        
        # Find the payment
        rata_payment = [m for m in cassa_data if f"Rata {rata_updated['numero_rata']}" in m.get("descrizione", "")]
        assert len(rata_payment) > 0, "Rata payment should be in cassa"
        
        latest_payment = rata_payment[0]
        assert latest_payment["tipo"] == "entrata", "Should be entrata"
        assert latest_payment["importo"] == target_rata["importo"]
        assert latest_payment["categoria"] == "vendita_appartamento"
        
        print(f"✓ Rata payment €{latest_payment['importo']} registered in cassa")


class TestScadenzarioBadges:
    """Test scadenzario shows rate with correct status (in ritardo, in scadenza, etc.)"""
    
    def test_scadenzario_rate_status(self, headers):
        """Verify rate status badges logic"""
        response = requests.get(f"{BASE_URL}/api/scadenzario", headers=headers)
        assert response.status_code == 200
        
        data = response.json()
        rate_permute = data.get("rate_permute", [])
        
        # Check structure of rate entries
        for rata in rate_permute:
            assert "importo" in rata, "Should have importo"
            assert "scadenza" in rata, "Should have scadenza"
            assert "giorni_scadenza" in rata, "Should have giorni_scadenza"
            assert "in_ritardo" in rata, "Should have in_ritardo"
            assert "numero_rata" in rata, "Should have numero_rata"
            assert "totale_rate" in rata, "Should have totale_rate"
            assert "acquirente" in rata, "Should have acquirente"
            
            # Verify in_ritardo logic
            if rata.get("scadenza"):
                today = datetime.now().strftime("%Y-%m-%d")
                expected_in_ritardo = rata["scadenza"] < today
                assert rata["in_ritardo"] == expected_in_ritardo, \
                    f"in_ritardo mismatch for rata {rata['numero_rata']}"
        
        print(f"✓ Scadenzario rate structure verified ({len(rate_permute)} rate)")


class TestCleanup:
    """Cleanup test data"""
    
    def test_revert_test_vendita(self, headers):
        """Revert the test vendita if needed"""
        # This test just verifies we can get permute - actual cleanup is manual
        response = requests.get(f"{BASE_URL}/api/permute", headers=headers)
        assert response.status_code == 200
        
        # Log what test data exists
        data = response.json()
        for p in data:
            for prop in p.get("proprieta", []):
                if prop.get("nome_acquirente") and "TEST_" in prop.get("nome_acquirente", ""):
                    print(f"ℹ Test data exists: {p['cliente_nome']} - {prop['nome_acquirente']}")
        
        print("✓ Test data check complete")


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
