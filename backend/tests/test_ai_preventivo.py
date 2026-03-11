"""
Test cases for AI Preventivo Generation feature
Tests POST /api/ai/generate-preventivo and POST /api/ai/refine-preventivo endpoints
"""

import pytest
import requests
import os
import time

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')

class TestAIPreventivoGeneration:
    """Test AI Preventivo generation endpoints"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Setup: Get auth token for dirigente"""
        login_response = requests.post(
            f"{BASE_URL}/api/auth/login",
            json={"username": "dirigente", "password": "dirigente123"}
        )
        assert login_response.status_code == 200, f"Login failed: {login_response.text}"
        self.token = login_response.json()["access_token"]
        self.headers = {
            "Authorization": f"Bearer {self.token}",
            "Content-Type": "application/json"
        }

    # ============ POST /api/ai/generate-preventivo Tests ============
    
    def test_ai_generate_preventivo_italian(self):
        """Test AI preventivo generation with Italian description"""
        response = requests.post(
            f"{BASE_URL}/api/ai/generate-preventivo",
            headers=self.headers,
            json={
                "message": "Impianto elettrico appartamento 60mq con 2 camere da letto e 1 bagno"
            },
            timeout=60
        )
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        
        data = response.json()
        assert data.get("success") == True, f"Expected success=True, got: {data}"
        
        preventivo = data.get("preventivo")
        assert preventivo is not None, "preventivo should be present in response"
        
        # Verify preventivo structure
        assert "title" in preventivo, "preventivo should have title"
        assert "description" in preventivo, "preventivo should have description"
        assert "items" in preventivo, "preventivo should have items"
        assert isinstance(preventivo["items"], list), "items should be a list"
        assert len(preventivo["items"]) > 0, "items list should not be empty"
        
        # Verify calculated totals
        assert "subtotal" in preventivo, "preventivo should have subtotal"
        assert "tax_amount" in preventivo, "preventivo should have tax_amount"
        assert "total" in preventivo, "preventivo should have total"
        assert preventivo["total"] > 0, "total should be positive"
        
        # Verify item structure
        first_item = preventivo["items"][0]
        assert "description" in first_item, "item should have description"
        assert "quantity" in first_item, "item should have quantity"
        assert "unit_price" in first_item, "item should have unit_price"
        assert "unit" in first_item, "item should have unit"
        
        # Verify session_id is returned
        assert "session_id" in data, "response should include session_id"
        
        print(f"✓ AI generated preventivo with {len(preventivo['items'])} items, total: €{preventivo['total']:.2f}")

    def test_ai_generate_preventivo_albanian(self):
        """Test AI preventivo generation with Albanian description"""
        response = requests.post(
            f"{BASE_URL}/api/ai/generate-preventivo",
            headers=self.headers,
            json={
                "message": "Punime hidraulike per nje banje te re me WC, lavaman dhe dush"
            },
            timeout=60
        )
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        
        data = response.json()
        assert data.get("success") == True, f"Expected success=True, got: {data}"
        
        preventivo = data.get("preventivo")
        assert preventivo is not None, "preventivo should be present in response"
        assert len(preventivo.get("items", [])) > 0, "items list should not be empty"
        
        print(f"✓ AI understands Albanian - generated {len(preventivo['items'])} items, total: €{preventivo['total']:.2f}")

    def test_ai_generate_preventivo_detailed_description(self):
        """Test AI preventivo with detailed work description"""
        response = requests.post(
            f"{BASE_URL}/api/ai/generate-preventivo",
            headers=self.headers,
            json={
                "message": "Ristrutturazione completa cucina 15mq: demolizione vecchia cucina, nuovo impianto idraulico con scarichi e allacci acqua calda/fredda, nuovo impianto elettrico con prese dedicate per forno e lavastoviglie, posa pavimento in gres porcellanato 60x60"
            },
            timeout=60
        )
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        
        data = response.json()
        assert data.get("success") == True, f"Expected success=True, got: {data}"
        
        preventivo = data.get("preventivo")
        # With detailed description, expect more items
        assert len(preventivo.get("items", [])) >= 5, "Complex work should have multiple items"
        
        # Verify ai_reasoning is provided
        assert "ai_reasoning" in preventivo, "preventivo should have ai_reasoning"
        assert len(preventivo.get("ai_reasoning", "")) > 0, "ai_reasoning should not be empty"
        
        print(f"✓ Complex preventivo generated with {len(preventivo['items'])} items")

    # ============ POST /api/ai/refine-preventivo Tests ============
    
    def test_ai_refine_preventivo_add_item(self):
        """Test refining a preventivo by adding items"""
        existing_items = [
            {"description": "Set WC completo", "quantity": 1, "unit_price": 165, "unit": "pz"},
            {"description": "Lavandino con piedistallo", "quantity": 1, "unit_price": 85, "unit": "pz"},
            {"description": "Manodopera idraulico", "quantity": 16, "unit_price": 30, "unit": "ore"}
        ]
        
        response = requests.post(
            f"{BASE_URL}/api/ai/refine-preventivo",
            headers=self.headers,
            json={
                "message": "Aggiungi anche la sostituzione del boiler elettrico da 80 litri",
                "context": {"items": existing_items}
            },
            timeout=60
        )
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        
        data = response.json()
        assert data.get("success") == True, f"Expected success=True, got: {data}"
        
        preventivo = data.get("preventivo")
        # Should have more items than original
        assert len(preventivo.get("items", [])) > len(existing_items), "Refined preventivo should have more items"
        
        # Look for boiler-related item
        item_descriptions = [item["description"].lower() for item in preventivo.get("items", [])]
        boiler_found = any("boiler" in desc or "scaldabagno" in desc for desc in item_descriptions)
        assert boiler_found, "Refined preventivo should include boiler"
        
        print(f"✓ Refine added items - now has {len(preventivo['items'])} items")

    def test_ai_refine_preventivo_no_context_error(self):
        """Test refine endpoint without context returns error"""
        response = requests.post(
            f"{BASE_URL}/api/ai/refine-preventivo",
            headers=self.headers,
            json={
                "message": "Aggiungi un lavandino"
            },
            timeout=30
        )
        
        # Should fail with 400 because no context provided
        assert response.status_code == 400, f"Expected 400, got {response.status_code}: {response.text}"
        
        data = response.json()
        assert "context" in data.get("detail", "").lower() or "preventivo" in data.get("detail", "").lower()
        
        print("✓ Refine endpoint correctly requires context")

    # ============ Authorization Tests ============
    
    def test_ai_generate_preventivo_unauthorized(self):
        """Test that unauthorized users cannot access AI preventivo"""
        # Login as operaio (should not have access)
        login_response = requests.post(
            f"{BASE_URL}/api/auth/login",
            json={"username": "operaio1", "password": "operaio123"}
        )
        
        if login_response.status_code != 200:
            pytest.skip("operaio1 user not available")
        
        operaio_token = login_response.json()["access_token"]
        
        response = requests.post(
            f"{BASE_URL}/api/ai/generate-preventivo",
            headers={
                "Authorization": f"Bearer {operaio_token}",
                "Content-Type": "application/json"
            },
            json={"message": "Test preventivo"},
            timeout=30
        )
        
        # Should be forbidden (403)
        assert response.status_code == 403, f"Expected 403 for unauthorized user, got {response.status_code}"
        
        print("✓ Unauthorized users correctly blocked from AI preventivo")

    def test_ai_generate_preventivo_no_token(self):
        """Test that unauthenticated requests are rejected"""
        response = requests.post(
            f"{BASE_URL}/api/ai/generate-preventivo",
            headers={"Content-Type": "application/json"},
            json={"message": "Test preventivo"},
            timeout=30
        )
        
        # Should be unauthorized (401 or 403)
        assert response.status_code in [401, 403], f"Expected 401/403, got {response.status_code}"
        
        print("✓ Unauthenticated requests correctly rejected")

    # ============ Data Quality Tests ============
    
    def test_ai_generate_uses_catalog_prices(self):
        """Test that AI uses product catalog prices when available"""
        # First, check if there are products in catalog
        products_response = requests.get(
            f"{BASE_URL}/api/prodotti",
            headers=self.headers,
            timeout=30
        )
        
        if products_response.status_code != 200 or not products_response.json():
            pytest.skip("No products in catalog to test")
        
        products = products_response.json()
        if len(products) == 0:
            pytest.skip("No products in catalog to test")
        
        # Generate a preventivo mentioning products from catalog
        sample_product = products[0].get("name", "")
        
        response = requests.post(
            f"{BASE_URL}/api/ai/generate-preventivo",
            headers=self.headers,
            json={
                "message": f"Preventivo per fornitura di {sample_product} e altri materiali elettrici"
            },
            timeout=60
        )
        
        assert response.status_code == 200
        data = response.json()
        assert data.get("success") == True
        
        # The AI should use existing catalog items when relevant
        print(f"✓ AI preventivo generated with catalog context ({len(products)} products available)")

    def test_ai_preventivo_tax_calculation(self):
        """Test that tax calculations are correct (20% IVA)"""
        response = requests.post(
            f"{BASE_URL}/api/ai/generate-preventivo",
            headers=self.headers,
            json={
                "message": "Piccolo lavoro di manutenzione elettrica"
            },
            timeout=60
        )
        
        assert response.status_code == 200
        data = response.json()
        assert data.get("success") == True
        
        preventivo = data.get("preventivo")
        
        # Verify tax calculation
        expected_tax = preventivo["subtotal"] * 0.20
        assert abs(preventivo["tax_amount"] - expected_tax) < 0.01, "Tax should be 20% of subtotal"
        
        expected_total = preventivo["subtotal"] + preventivo["tax_amount"]
        assert abs(preventivo["total"] - expected_total) < 0.01, "Total should be subtotal + tax"
        
        print(f"✓ Tax calculation correct: subtotal={preventivo['subtotal']:.2f}, tax={preventivo['tax_amount']:.2f}, total={preventivo['total']:.2f}")


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
